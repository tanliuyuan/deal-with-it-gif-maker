import type { Size } from "./gifSize";

/** A rectangle as fractions (0 to 1) of the image's width and height. */
export type Rect = { x: number; y: number; width: number; height: number };

export type Rotation = 0 | 90 | 180 | 270;

/**
 * Edits to the original photo, applied in this order: rotate clockwise by `rotation`, then mirror
 * left-to-right if `flipped`, then crop to `crop` (measured on the rotated and flipped photo).
 * Edits always start from the original, so editing again never loses more quality.
 */
/** `shape` is the crop shape picked in the editor; reopening it keeps a square crop square. */
export type Edits = { rotation: Rotation; flipped: boolean; crop: Rect; shape: "free" | "square" };

export const FULL: Rect = { x: 0, y: 0, width: 1, height: 1 };
export const NO_EDITS: Edits = { rotation: 0, flipped: false, crop: FULL, shape: "free" };

/** The smallest a crop can be, as a fraction of each side. */
const MIN_CROP = 0.01;

/** Whether two sets of edits give the same photo (the crop shape setting aside). */
export const samePhoto = (a: Edits, b: Edits) =>
  a.rotation === b.rotation &&
  a.flipped === b.flipped &&
  JSON.stringify(a.crop) === JSON.stringify(b.crop);

export const isUnedited = (e: Edits) => samePhoto(e, NO_EDITS);

// Rounds away floating-point noise, so flipping twice gives back exactly the same crop.
const tidy = ({ x, y, width, height }: Rect): Rect => {
  const r = (n: number) => Math.round(n * 1e9) / 1e9;
  return { x: r(x), y: r(y), width: r(width), height: r(height) };
};

/** Keeps a crop inside the photo, at least 1% of it on each side. */
export function clampToPhoto({ x, y, width, height }: Rect): Rect {
  const w = Math.min(1, Math.max(MIN_CROP, width));
  const h = Math.min(1, Math.max(MIN_CROP, height));
  return tidy({
    x: Math.min(1 - w, Math.max(0, x)),
    y: Math.min(1 - h, Math.max(0, y)),
    width: w,
    height: h,
  });
}

/** The photo's size after rotating (before cropping). */
export function rotatedSize(photo: Size, rotation: Rotation): Size {
  return rotation % 180 === 0 ? photo : { width: photo.height, height: photo.width };
}

/** Turns the photo a quarter turn; the crop turns with it so it covers the same part. */
export function rotate(edits: Edits, direction: "left" | "right"): Edits {
  const { x, y, width, height } = edits.crop;
  const crop =
    direction === "right"
      ? { x: 1 - y - height, y: x, width: height, height: width }
      : { x: y, y: 1 - x - width, width: height, height: width };
  // Mirroring swaps which way a turn goes, so a flipped photo turns the other way underneath.
  const step = (direction === "right") !== edits.flipped ? 90 : 270;
  return { ...edits, rotation: ((edits.rotation + step) % 360) as Rotation, crop: tidy(crop) };
}

/** Mirrors the photo left-to-right; the crop mirrors with it. */
export function flip(edits: Edits): Edits {
  const { x, width } = edits.crop;
  return { ...edits, flipped: !edits.flipped, crop: tidy({ ...edits.crop, x: 1 - x - width }) };
}

/** The biggest centered square on an image of this size. */
export function squareCrop(image: Size): Rect {
  const side = Math.min(image.width, image.height);
  const width = side / image.width;
  const height = side / image.height;
  return tidy({ x: (1 - width) / 2, y: (1 - height) / 2, width, height });
}

/**
 * A square crop at (x, y) that is `width` wide, kept exactly square in the photo's pixels and
 * inside the photo. The width is clamped first and the height derived from it, so clamping can't
 * stretch it out of square.
 */
export function squareCropAt(image: Size, { x, y, width }: Pick<Rect, "x" | "y" | "width">): Rect {
  // As narrow as the minimum allows in both directions, and no wider than the biggest square.
  const narrowest = Math.max(MIN_CROP, (MIN_CROP * image.height) / image.width);
  const w = Math.min(squareCrop(image).width, Math.max(narrowest, width));
  return clampToPhoto({ x, y, width: w, height: (w * image.width) / image.height });
}

/** The cropped area in pixels on an image of this size, rounded to whole pixels. */
export function cropPixels(image: Size, crop: Rect) {
  const x = Math.round(crop.x * image.width);
  const y = Math.round(crop.y * image.height);
  return {
    x,
    y,
    width: Math.max(1, Math.min(image.width - x, Math.round(crop.width * image.width))),
    height: Math.max(1, Math.min(image.height - y, Math.round(crop.height * image.height))),
  };
}

/**
 * The most pixels we put in one canvas. iOS Safari refuses canvases over 16,777,216 pixels (other
 * browsers allow more), so a bigger photo, like a 48 MP phone photo, is scaled down to fit.
 */
export const MAX_CANVAS_PIXELS = 16_000_000;

/** Pixels for the editor's preview: plenty for a screen, and quick to redraw on every turn. */
export const PREVIEW_PIXELS = 2_000_000;

/**
 * The longest side any canvas we make may have. Browsers refuse much longer sides (Chrome and
 * Firefox stop at 32,767px) even when the pixel count is fine, as in a long panorama.
 */
export const MAX_CANVAS_SIDE = 16_384;

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(`The browser can't draw a ${canvas.width}×${canvas.height} image`);
  return ctx;
}

/** Draws the photo rotated and flipped, without cropping, scaled down to at most `maxPixels`. */
export function drawRotated(
  photo: HTMLImageElement,
  edits: Edits,
  maxPixels = MAX_CANVAS_PIXELS,
): HTMLCanvasElement {
  const natural = { width: photo.naturalWidth, height: photo.naturalHeight };
  const scale = Math.min(
    1,
    Math.sqrt(maxPixels / (natural.width * natural.height)),
    MAX_CANVAS_SIDE / Math.max(natural.width, natural.height),
  );
  const drawn = {
    width: Math.max(1, Math.floor(natural.width * scale)),
    height: Math.max(1, Math.floor(natural.height * scale)),
  };
  const size = rotatedSize(drawn, edits.rotation);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = context(canvas);
  // JPEG and GIF have no transparency; white here keeps the preview and the result the same.
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.translate(size.width / 2, size.height / 2);
  if (edits.flipped) ctx.scale(-1, 1);
  ctx.rotate((edits.rotation * Math.PI) / 180);
  ctx.drawImage(photo, -drawn.width / 2, -drawn.height / 2, drawn.width, drawn.height);
  return canvas;
}

const toObjectUrl = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<string>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(URL.createObjectURL(blob)) : reject(new Error("Couldn't save the image")),
      type,
      0.92,
    ),
  );

/** A screen-sized preview of the photo rotated and flipped (not cropped), as an object URL. */
export async function renderPreview(photo: HTMLImageElement, edits: Edits): Promise<string> {
  return toObjectUrl(drawRotated(photo, edits, PREVIEW_PIXELS), "image/jpeg");
}

/** Applies the edits to the full-resolution photo and returns the result as an object URL. */
export async function renderEdited(photo: HTMLImageElement, edits: Edits): Promise<string> {
  const rotated = drawRotated(photo, edits);
  const area = cropPixels(rotated, edits.crop);
  const canvas = document.createElement("canvas");
  canvas.width = area.width;
  canvas.height = area.height;
  const ctx = context(canvas);
  ctx.drawImage(rotated, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  return toObjectUrl(canvas, "image/jpeg");
}
