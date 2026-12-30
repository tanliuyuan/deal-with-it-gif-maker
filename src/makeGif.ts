import type { GifJob, Pixels } from "./encodeGif";
import type { Size } from "./gifSize";
import type { GifWorkerReply } from "./gifWorker";

/** Where the sunglasses are, in pixels on the photo as shown in the editor. */
export type Box = { x: number; y: number; width: number; height: number };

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
function pixels(
  image: CanvasImageSource,
  size: Size,
  options: { background?: string; smooth: boolean },
): Pixels {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  // Browsers return null when a canvas is bigger than they allow (iOS Safari: ~16.7M pixels).
  if (!ctx) throw new Error(`The browser can't draw a ${size.width}×${size.height} image`);
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, size.width, size.height);
  }
  ctx.imageSmoothingEnabled = options.smooth;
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

/**
 * Makes the GIF at `output` size from the full-resolution photo. `sunglassesBox` is measured on
 * the photo as shown (`shownWidth` wide) and scaled up or down to match.
 */
export async function makeGif(
  photo: HTMLImageElement,
  sunglasses: HTMLImageElement,
  sunglassesBox: Box,
  shownWidth: number,
  output: Size,
): Promise<Gif> {
  const scale = output.width / shownWidth;
  const glassesSize = {
    width: Math.max(1, Math.round(sunglassesBox.width * scale)),
    height: Math.max(1, Math.round(sunglassesBox.height * scale)),
  };
  const job: GifJob = {
    // GIFs have no partial transparency, so transparent parts of a photo become white.
    background: pixels(photo, output, { background: "white", smooth: true }),
    // At their own small size; the encoder scales them up, so no canvas is ever as big as they are
    // in a large GIF.
    sunglasses: pixels(
      sunglasses,
      { width: sunglasses.naturalWidth, height: sunglasses.naturalHeight },
      { smooth: false },
    ),
    glassesSize,
    x: sunglassesBox.x * scale,
    tops: slideTops(sunglassesBox.y * scale, glassesSize.height),
    frameMs: FRAME_MS,
  };
  const bytes = await encodeInWorker(job);
  return {
    url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/gif" })),
    bytes: bytes.byteLength,
  };
}
