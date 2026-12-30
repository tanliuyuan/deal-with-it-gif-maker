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

/**
 * Makes the GIF at `output` size from the full-resolution photo. `sunglassesBox` is measured on
 * the photo as shown (`shownWidth` wide) and scaled up or down to match.
 */
export function makeGif(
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

  const frames = slideTops(sunglassesBox.y * scale, box.height).map((top) => {
    const canvas = document.createElement("canvas");
    canvas.width = output.width;
    canvas.height = output.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white"; // GIFs have no partial transparency
    ctx.fillRect(0, 0, output.width, output.height);
    ctx.drawImage(photo, 0, 0, output.width, output.height);
    ctx.imageSmoothingEnabled = false; // keep the pixel-art sunglasses crisp at any size
    ctx.drawImage(sunglasses, box.x, top, box.width, box.height);
    return canvas.toDataURL("image/png");
  });

  return new Promise((resolve, reject) => {
    gifshot.createGIF(
      {
        images: frames,
        gifWidth: output.width,
        gifHeight: output.height,
        numWorkers: 5,
        // gifshot counts frame time in tenths of a second.
        frameDuration: FRAME_SECONDS * 10,
        sampleInterval: 10,
      },
      (result) =>
        result.error ? reject(new Error(result.errorMsg ?? "GIF failed")) : resolve(result.image),
    );
  });
}
