import { turnedSize, type GifJob, type GlassesInGif, type Pixels } from "./encodeGif";
import type { Size } from "./gifSize";
import type { GifWorkerReply } from "./gifWorker";

/**
 * Where the sunglasses are, in pixels on the photo as shown in the editor: their box before
 * turning, and how far they're turned around its center, in radians clockwise.
 */
export type Box = { x: number; y: number; width: number; height: number; angle: number };

/** A finished GIF: an object URL to show and download it, and its size in bytes. */
export type Gif = { url: string; bytes: number };

/** Frames of the sunglasses sliding down, then frames held still at the end. */
export const SLIDE_FRAMES = 20;
export const HOLD_FRAMES = 10;
/** Milliseconds per frame. Held frames are merged into one long frame by the encoder. */
export const FRAME_MS = 100;

/** The sunglasses' top edge in each frame: from just above the photo down to where they were placed. */
export function slideTops(endTop: number, height: number): number[] {
  const start = -height;
  const slide = Array.from(
    { length: SLIDE_FRAMES },
    (_, i) => start + ((endTop - start) * i) / (SLIDE_FRAMES - 1),
  );
  return [...slide, ...Array<number>(HOLD_FRAMES).fill(endTop)];
}

/** Draws an image at a given size and reads back its pixels. */
function pixels(image: CanvasImageSource, size: Size, background?: string): Pixels {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  // Browsers return null when a canvas is bigger than they allow (iOS Safari: ~16.7M pixels).
  if (!ctx) throw new Error(`The browser can't draw a ${size.width}×${size.height} image`);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size.width, size.height);
  }
  ctx.drawImage(image, 0, 0, size.width, size.height);
  return {
    width: size.width,
    height: size.height,
    data: ctx.getImageData(0, 0, size.width, size.height).data,
  };
}

/** Runs the encoder in a worker, so the page stays responsive. */
function encodeInWorker(job: GifJob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./gifWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<GifWorkerReply>) => {
      worker.terminate();
      if (data.ok) resolve(data.bytes);
      else reject(new Error(data.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "The GIF encoder failed"));
    };
    worker.postMessage(job, [job.background.data.buffer, job.sunglasses.data.buffer]);
  });
}

/** Where one pair of sunglasses goes in a GIF `scale` times the size of the photo as shown. */
function inGif(box: Box, scale: number): GlassesInGif {
  const size = {
    width: Math.max(1, Math.round(box.width * scale)),
    height: Math.max(1, Math.round(box.height * scale)),
  };
  // The encoder works with the box the turned sunglasses fit in, centered on the same spot.
  const turned = turnedSize(size, box.angle);
  const center = {
    x: (box.x + box.width / 2) * scale,
    y: (box.y + box.height / 2) * scale,
  };
  return {
    size,
    angle: box.angle,
    x: center.x - turned.width / 2,
    tops: slideTops(center.y - turned.height / 2, turned.height),
  };
}

/**
 * Makes the GIF at `output` size from the full-resolution photo. `boxes` (one per pair of
 * sunglasses) are measured on the photo as shown (`shownWidth` wide) and scaled up or down to match.
 */
export async function makeGif(
  photo: HTMLImageElement,
  sunglasses: HTMLImageElement,
  boxes: Box[],
  shownWidth: number,
  output: Size,
): Promise<Gif> {
  const scale = output.width / shownWidth;
  const job: GifJob = {
    // GIFs have no partial transparency, so transparent parts of a photo become white.
    background: pixels(photo, output, "white"),
    // At their own small size; the encoder scales them up, so no canvas is ever as big as they are
    // in a large GIF.
    sunglasses: pixels(sunglasses, {
      width: sunglasses.naturalWidth,
      height: sunglasses.naturalHeight,
    }),
    glasses: boxes.map((box) => inGif(box, scale)),
    frameMs: FRAME_MS,
  };
  const bytes = await encodeInWorker(job);
  return {
    url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/gif" })),
    bytes: bytes.byteLength,
  };
}
