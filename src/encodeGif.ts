// Encodes the "deal with it" GIF. Runs in a worker (gifWorker.ts), so it must not touch the DOM.
//
// Only the sunglasses move, so after the first frame each frame stores just the pixels that
// changed and leaves the rest transparent, showing the previous frame through. That keeps GIFs a
// fraction of the size of storing every frame in full.
import { applyPalette, GIFEncoder, quantize } from "gifenc";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };

export type GifJob = {
  /** The photo at the GIF's size, RGBA. */
  background: Pixels;
  /**
   * The sunglasses image at its own size, RGBA. Pixels count as opaque from alpha 128 up. It's
   * scaled to `glassesSize` here, not on a canvas, so a big GIF never needs a huge canvas.
   */
  sunglasses: Pixels;
  /** The sunglasses' size in the GIF before turning, in whole GIF pixels. */
  glassesSize: { width: number; height: number };
  /** How far the sunglasses are turned around their center, in radians clockwise. */
  angle: number;
  /** The left edge of the box the turned sunglasses fit in (`turnedSize`), in GIF pixels. */
  x: number;
  /** That box's top edge in each frame, in GIF pixels. */
  tops: number[];
  /** How long each frame shows, in milliseconds. */
  frameMs: number;
};

/** The size of the box that something `size` big fits in once turned by `angle` radians. */
export function turnedSize(size: { width: number; height: number }, angle: number) {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  // Rounded to a millionth first, so a quarter turn of 12×4 is 4×12, not 5×13.
  const whole = (n: number) => Math.max(1, Math.ceil(Math.round(n * 1e6) / 1e6));
  return {
    width: whole(size.width * cos + size.height * sin),
    height: whole(size.width * sin + size.height * cos),
  };
}

/** GIF disposal method "do not dispose": the next frame draws on top of this one. */
const KEEP = 1;

/** Merges frames that would look the same, adding up how long they show. */
export function mergeFrames(tops: number[], frameMs: number, offScreen: (top: number) => boolean) {
  const frames: { top: number; delay: number }[] = [];
  for (const top of tops) {
    const last = frames[frames.length - 1];
    const same = last && (last.top === top || (offScreen(last.top) && offScreen(top)));
    if (same) last.delay += frameMs;
    else frames.push({ top, delay: frameMs });
  }
  return frames;
}

export function encodeGif({
  background,
  sunglasses,
  glassesSize,
  angle,
  x,
  tops,
  frameMs,
}: GifJob): Uint8Array {
  const { width, height } = background;
  const { width: glassesWidth, height: glassesHeight } = turnedSize(glassesSize, angle);
  const sx = Math.round(x);
  const rows = (top: number) => ({
    from: Math.max(0, Math.round(top)),
    to: Math.min(height, Math.round(top) + glassesHeight),
  });
  const offScreen = (top: number) => rows(top).from >= rows(top).to;
  // One palette for the whole GIF. The sunglasses get their own exact colors (they're a tiny part
  // of the picture, so reducing everything together would drop black). The photo gets the rest,
  // minus one slot that means "transparent".
  const glassesPalette = sunglassesColors(sunglasses);
  const photoPalette = quantize(background.data, 255 - glassesPalette.length);
  const photo = applyPalette(background.data, photoPalette);
  const glasses = applyPalette(sunglasses.data, glassesPalette).map((i) => i + photoPalette.length);
  // Added only after matching colors, so nothing can match the transparent slot by accident.
  const palette = [...photoPalette, ...glassesPalette, [0, 0, 0]];
  const transparentIndex = palette.length - 1;

  // The sunglasses at their size in the GIF and turned, as palette indexes, or -1 where they're
  // transparent. Each pixel takes the nearest pixel of the image, like a canvas with smoothing off,
  // so the pixel art stays crisp.
  const scaled = new Int16Array(glassesWidth * glassesHeight);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let gy = 0; gy < glassesHeight; gy++) {
    for (let gx = 0; gx < glassesWidth; gx++) {
      // This pixel's center, from the center of the box, turned back to where it is on the image.
      const dx = gx + 0.5 - glassesWidth / 2;
      const dy = gy + 0.5 - glassesHeight / 2;
      const u = (dx * cos + dy * sin) / glassesSize.width + 0.5;
      const v = (dy * cos - dx * sin) / glassesSize.height + 0.5;
      const column = Math.floor(u * sunglasses.width);
      const row = Math.floor(v * sunglasses.height);
      const inside =
        column >= 0 && column < sunglasses.width && row >= 0 && row < sunglasses.height;
      const i = row * sunglasses.width + column;
      scaled[gy * glassesWidth + gx] =
        inside && sunglasses.data[i * 4 + 3] >= 128 ? glasses[i] : -1;
    }
  }

  // What the GIF currently shows, as palette indexes.
  const shown = new Uint8Array(photo);
  // Which palette index a pixel should have with the sunglasses' top edge at `top`.
  const colorAt = (px: number, py: number, top: number) => {
    const gx = px - sx;
    const gy = py - Math.round(top);
    const color =
      gx >= 0 && gx < glassesWidth && gy >= 0 && gy < glassesHeight
        ? scaled[gy * glassesWidth + gx]
        : -1;
    return color >= 0 ? color : photo[py * width + px];
  };

  const gif = GIFEncoder();
  const frames = mergeFrames(tops, frameMs, offScreen);
  const columns = { from: Math.max(0, sx), to: Math.min(width, sx + glassesWidth) };

  frames.forEach(({ top, delay }, i) => {
    if (i === 0) {
      const { from, to } = rows(top);
      for (let py = from; py < to; py++)
        for (let px = columns.from; px < columns.to; px++)
          shown[py * width + px] = colorAt(px, py, top);
      gif.writeFrame(shown, width, height, { palette, delay, repeat: 0 });
      return;
    }
    // Only rows the sunglasses were on or are now on can change. Frames always start at the top
    // edge, so the frame only needs to reach down to the last changed row.
    const before = rows(frames[i - 1].top);
    const now = rows(top);
    const from = Math.min(before.from, now.from);
    const to = Math.max(before.to, now.to);
    const frameHeight = Math.max(1, to);
    const frame = new Uint8Array(width * frameHeight).fill(transparentIndex);
    for (let py = from; py < to; py++) {
      for (let px = columns.from; px < columns.to; px++) {
        const p = py * width + px;
        const color = colorAt(px, py, top);
        if (color !== shown[p]) frame[p] = shown[p] = color;
      }
    }
    gif.writeFrame(frame, width, frameHeight, {
      delay,
      transparent: true,
      transparentIndex,
      dispose: KEEP,
    });
  });

  gif.finish();
  return gif.bytes();
}

/** The sunglasses' colors: their few exact colors, or up to 32 if there are more. */
export function sunglassesColors(glasses: Pixels): number[][] {
  const seen = new Map<number, number[]>();
  const opaque: number[] = [];
  for (let i = 0; i < glasses.data.length; i += 4) {
    if (glasses.data[i + 3] < 128) continue;
    const [r, g, b] = glasses.data.subarray(i, i + 3);
    seen.set((r << 16) | (g << 8) | b, [r, g, b]);
    opaque.push(r, g, b, 255);
  }
  if (seen.size === 0) return [[0, 0, 0]];
  return seen.size <= 32 ? [...seen.values()] : quantize(new Uint8ClampedArray(opaque), 32);
}
