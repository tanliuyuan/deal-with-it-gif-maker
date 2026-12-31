// Encodes the "deal with it" GIF. Runs in a worker (gifWorker.ts), so it must not touch the DOM.
//
// Only the sunglasses move, so after the first frame each frame stores just the pixels that
// changed and leaves the rest transparent, showing the previous frame through. That keeps GIFs a
// fraction of the size of storing every frame in full.
import { applyPalette, GIFEncoder, quantize } from "gifenc";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };

/** One pair of sunglasses in the GIF. */
export type GlassesInGif = {
  /** Their size in the GIF before turning, in whole GIF pixels. */
  size: { width: number; height: number };
  /** How far they're turned around their center, in radians clockwise. */
  angle: number;
  /** The left edge of the box the turned sunglasses fit in (`turnedSize`), in GIF pixels. */
  x: number;
  /** That box's top edge in each frame, in GIF pixels. Every pair has the same number of frames. */
  tops: number[];
};

export type GifJob = {
  /** The photo at the GIF's size, RGBA. */
  background: Pixels;
  /**
   * The sunglasses image at its own size, RGBA. Pixels count as opaque from alpha 128 up. It's
   * scaled to each pair's size here, not on a canvas, so a big GIF never needs a huge canvas.
   */
  sunglasses: Pixels;
  /** Each pair of sunglasses. Later ones are drawn on top. */
  glasses: GlassesInGif[];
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
export function mergeFrames<T>(states: T[], frameMs: number, same: (a: T, b: T) => boolean) {
  const frames: { state: T; delay: number }[] = [];
  for (const state of states) {
    const last = frames[frames.length - 1];
    if (last && same(last.state, state)) last.delay += frameMs;
    else frames.push({ state, delay: frameMs });
  }
  return frames;
}

type Range = { from: number; to: number };

/** A pair of sunglasses scaled and turned to its size in the GIF, ready to draw. */
type Sprite = {
  width: number;
  height: number;
  left: number;
  /** Palette indexes, or -1 where they're transparent. */
  pixels: Int16Array;
  columns: Range;
  tops: number[];
};

/**
 * The sunglasses at their size in the GIF and turned. Each pixel takes the nearest pixel of the
 * image, like a canvas with smoothing off, so the pixel art stays crisp.
 */
function sprite(sunglasses: Pixels, colors: Uint8Array, g: GlassesInGif, gifWidth: number): Sprite {
  const { width, height } = turnedSize(g.size, g.angle);
  const pixels = new Int16Array(width * height);
  const cos = Math.cos(g.angle);
  const sin = Math.sin(g.angle);
  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      // This pixel's center, from the center of the box, turned back to where it is on the image.
      const dx = gx + 0.5 - width / 2;
      const dy = gy + 0.5 - height / 2;
      const u = (dx * cos + dy * sin) / g.size.width + 0.5;
      const v = (dy * cos - dx * sin) / g.size.height + 0.5;
      const column = Math.floor(u * sunglasses.width);
      const row = Math.floor(v * sunglasses.height);
      const inside =
        column >= 0 && column < sunglasses.width && row >= 0 && row < sunglasses.height;
      const i = row * sunglasses.width + column;
      pixels[gy * width + gx] = inside && sunglasses.data[i * 4 + 3] >= 128 ? colors[i] : -1;
    }
  }
  const left = Math.round(g.x);
  const columns = { from: Math.max(0, left), to: Math.min(gifWidth, left + width) };
  return { width, height, left, pixels, columns, tops: g.tops.map(Math.round) };
}

export function encodeGif({ background, sunglasses, glasses, frameMs }: GifJob): Uint8Array {
  if (glasses.length === 0) throw new Error("No sunglasses to put on the photo");
  const { width, height } = background;
  // One palette for the whole GIF. The sunglasses get their own exact colors (they're a tiny part
  // of the picture, so reducing everything together would drop black). The photo gets the rest,
  // minus one slot that means "transparent".
  const glassesPalette = sunglassesColors(sunglasses);
  const photoPalette = quantize(background.data, 255 - glassesPalette.length);
  const photo = applyPalette(background.data, photoPalette);
  const glassesColors = applyPalette(sunglasses.data, glassesPalette).map(
    (i) => i + photoPalette.length,
  );
  // Added only after matching colors, so nothing can match the transparent slot by accident.
  const palette = [...photoPalette, ...glassesPalette, [0, 0, 0]];
  const transparentIndex = palette.length - 1;

  const sprites = glasses.map((g) => sprite(sunglasses, glassesColors, g, width));
  // The rows a sprite covers in frame `f`; empty (from >= to) when it's off the photo.
  const rows = (s: Sprite, f: number): Range => ({
    from: Math.max(0, s.tops[f]),
    to: Math.min(height, s.tops[f] + s.height),
  });
  const offScreen = (s: Sprite, f: number) => rows(s, f).from >= rows(s, f).to;
  // The columns any sunglasses ever cover. Nothing outside them changes.
  const columns = {
    from: Math.min(...sprites.map((s) => s.columns.from)),
    to: Math.max(...sprites.map((s) => s.columns.to)),
  };

  // What the GIF currently shows, as palette indexes.
  const shown = new Uint8Array(photo);
  // Which palette index a pixel should have in frame `f`. Later sunglasses are on top.
  const colorAt = (px: number, py: number, f: number) => {
    for (let k = sprites.length - 1; k >= 0; k--) {
      const s = sprites[k];
      const gx = px - s.left;
      const gy = py - s.tops[f];
      if (gx < 0 || gx >= s.width || gy < 0 || gy >= s.height) continue;
      const color = s.pixels[gy * s.width + gx];
      if (color >= 0) return color;
    }
    return photo[py * width + px];
  };
  // The rows that can differ between frames `a` and `b`: those any sunglasses are on in either.
  const changedRows = (a: number, b: number): Range => {
    const ranges = sprites.flatMap((s) => [rows(s, a), rows(s, b)]).filter((r) => r.from < r.to);
    if (ranges.length === 0) return { from: 0, to: 0 };
    return {
      from: Math.min(...ranges.map((r) => r.from)),
      to: Math.max(...ranges.map((r) => r.to)),
    };
  };

  const frameCount = Math.min(...sprites.map((s) => s.tops.length));
  const sameLook = (a: number, b: number) =>
    sprites.every((s) => s.tops[a] === s.tops[b] || (offScreen(s, a) && offScreen(s, b)));
  const frames = mergeFrames(
    Array.from({ length: frameCount }, (_, f) => f),
    frameMs,
    sameLook,
  );

  const gif = GIFEncoder();
  frames.forEach(({ state: f, delay }, i) => {
    if (i === 0) {
      const { from, to } = changedRows(f, f);
      for (let py = from; py < to; py++)
        for (let px = columns.from; px < columns.to; px++)
          shown[py * width + px] = colorAt(px, py, f);
      gif.writeFrame(shown, width, height, { palette, delay, repeat: 0 });
      return;
    }
    // Only rows sunglasses were on or are now on can change. Frames always start at the top edge,
    // so the frame only needs to reach down to the last changed row.
    const { from, to } = changedRows(frames[i - 1].state, f);
    const frameHeight = Math.max(1, to);
    const frame = new Uint8Array(width * frameHeight).fill(transparentIndex);
    for (let py = from; py < to; py++) {
      for (let px = columns.from; px < columns.to; px++) {
        const p = py * width + px;
        const color = colorAt(px, py, f);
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
