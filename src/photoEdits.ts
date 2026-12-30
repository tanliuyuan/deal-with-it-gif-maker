import type { Size } from "./gifSize";

/** A rectangle as fractions (0 to 1) of the image's width and height. */
export type Rect = { x: number; y: number; width: number; height: number };

export type Rotation = 0 | 90 | 180 | 270;

/**
 * Edits to the original photo, applied in this order: rotate clockwise by `rotation`, then mirror
 * left-to-right if `flipped`, then crop to `crop` (measured on the rotated and flipped photo).
 * Edits always start from the original, so editing again never loses more quality.
 */
export type Edits = { rotation: Rotation; flipped: boolean; crop: Rect };

export const FULL: Rect = { x: 0, y: 0, width: 1, height: 1 };
export const NO_EDITS: Edits = { rotation: 0, flipped: false, crop: FULL };

export const isUnedited = (e: Edits) =>
  e.rotation === 0 && !e.flipped && JSON.stringify(e.crop) === JSON.stringify(FULL);

// Rounds away floating-point noise, so flipping twice gives back exactly the same crop.
const tidy = ({ x, y, width, height }: Rect): Rect => {
  const r = (n: number) => Math.round(n * 1e9) / 1e9;
  return { x: r(x), y: r(y), width: r(width), height: r(height) };
};

/** Keeps a crop inside the photo, at least 1% of it on each side. */
export function clampToPhoto({ x, y, width, height }: Rect): Rect {
  const w = Math.min(1, Math.max(0.01, width));
  const h = Math.min(1, Math.max(0.01, height));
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
  // The widest a square can be, as a fraction of the width, and the smallest any crop can be.
  const widest = Math.min(1, image.height / image.width);
  const narrowest = Math.max(0.01, (0.01 * image.height) / image.width);
  const w = Math.min(widest, Math.max(narrowest, width));
  return clampToPhoto({ x, y, width: w, height: (w * image.width) / image.height });
}

/** Whether a crop is square in the photo's pixels (within a pixel) and not the whole photo. */
export function isSquareCrop(image: Size, crop: Rect): boolean {
  const whole = crop.x === 0 && crop.y === 0 && crop.width === 1 && crop.height === 1;
  return !whole && Math.abs(crop.width * image.width - crop.height * image.height) <= 1;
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
  const scale = Math.min(1, Math.sqrt(maxPixels / (natural.width * natural.height)));
  const drawn = {
    width: Math.max(1, Math.floor(natural.width * scale)),
    height: Math.max(1, Math.floor(natural.height * scale)),
  };
  const size = rotatedSize(drawn, edits.rotation);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = context(canvas);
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
  ctx.fillStyle = "white"; // the GIF has no transparency anyway, and JPEG needs a background
  ctx.fillRect(0, 0, area.width, area.height);
  ctx.drawImage(rotated, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  return toObjectUrl(canvas, "image/jpeg");
}
