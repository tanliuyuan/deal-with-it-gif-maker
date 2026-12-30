import gifshot from "gifshot";
import type { Size } from "./gifSize";

/** Where the sunglasses are, in pixels on the photo as shown in the editor. */
export type Box = { x: number; y: number; width: number; height: number };

/** Frames of the sunglasses sliding down, then frames held still at the end. */
export const SLIDE_FRAMES = 20;
export const HOLD_FRAMES = 10;
/** Seconds per frame. */
const FRAME_SECONDS = 0.1;

/** The sunglasses' top edge in each frame: from just above the photo down to where they were placed. */
export function slideTops(endTop: number, height: number): number[] {
  const start = -height;
  const slide = Array.from(
    { length: SLIDE_FRAMES },
    (_, i) => start + ((endTop - start) * i) / (SLIDE_FRAMES - 1),
  );
  return [...slide, ...Array<number>(HOLD_FRAMES).fill(endTop)];
}

/** Lets the browser paint and handle input between chunks of work. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  // Browsers return null when a canvas is bigger than they allow (iOS Safari: ~16.7M pixels).
  if (!ctx) throw new Error(`The browser can't draw a ${canvas.width}×${canvas.height} image`);
  return ctx;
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
): Promise<string> {
  const scale = output.width / shownWidth;
  const box = {
    x: sunglassesBox.x * scale,
    width: sunglassesBox.width * scale,
    height: sunglassesBox.height * scale,
  };

  // Scale the photo once; every frame starts from this copy.
  const background = document.createElement("canvas");
  background.width = output.width;
  background.height = output.height;
  const bg = context(background);
  bg.fillStyle = "white"; // GIFs have no partial transparency
  bg.fillRect(0, 0, output.width, output.height);
  bg.drawImage(photo, 0, 0, output.width, output.height);

  // gifshot takes canvases directly, so frames are never encoded to PNG and back.
  const frames: HTMLCanvasElement[] = [];
  for (const top of slideTops(sunglassesBox.y * scale, box.height)) {
    await nextTask();
    const frame = document.createElement("canvas");
    frame.width = output.width;
    frame.height = output.height;
    const ctx = context(frame);
    ctx.drawImage(background, 0, 0);
    ctx.imageSmoothingEnabled = false; // keep the pixel-art sunglasses crisp at any size
    ctx.drawImage(sunglasses, box.x, top, box.width, box.height);
    frames.push(frame);
  }

  return new Promise((resolve, reject) => {
    gifshot.createGIF(
      {
        images: frames,
        gifWidth: output.width,
        gifHeight: output.height,
        numWorkers: 5,
        // Each frame shows for `interval` seconds. (`frameDuration` is how many times gifshot
        // repeats each frame, despite the name.)
        interval: FRAME_SECONDS,
        frameDuration: 1,
        sampleInterval: 10,
      },
      (result) =>
        result.error ? reject(new Error(result.errorMsg ?? "GIF failed")) : resolve(result.image),
    );
  });
}
