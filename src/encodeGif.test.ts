import { GifReader } from "omggif";
import {
  encodeGif,
  mergeFrames,
  turnedSize,
  type GifJob,
  type GlassesInGif,
  type Pixels,
} from "./encodeGif";
import { FRAME_MS, HOLD_FRAMES, SLIDE_FRAMES, slideTops } from "./makeGif";

// A 64×48 test "photo": a smooth gradient, so it has lots of colors like a real one.
function photo(width = 64, height = 48): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) data.set([x * 4, y * 5, 128, 255], (y * width + x) * 4);
  return { width, height, data };
}

// 12×4 "sunglasses": black, with the corners transparent.
function glasses(): Pixels {
  const width = 12,
    height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const corner = (x === 0 || x === width - 1) && (y === 0 || y === height - 1);
      data.set([0, 0, 0, corner ? 0 : 255], (y * width + x) * 4);
    }
  return { width, height, data };
}

// One pair of sunglasses, 12×4 at (26, 20), sliding in from above.
const pair = (overrides: Partial<GlassesInGif> = {}): GlassesInGif => ({
  size: { width: 12, height: 4 },
  angle: 0,
  x: 26,
  tops: slideTops(20, 4),
  ...overrides,
});

// A GIF job with one pair. `onePair` changes that pair; `rest` changes the rest of the job.
const job = (onePair: Partial<GlassesInGif> = {}, rest: Partial<GifJob> = {}): GifJob => ({
  background: photo(),
  sunglasses: glasses(),
  glasses: [pair(onePair)],
  frameMs: FRAME_MS,
  ...rest,
});

/** Decodes a GIF and plays it like a browser would, returning what each frame looks like. */
function play(bytes: Uint8Array) {
  const reader = new GifReader(bytes);
  const screen = new Uint8ClampedArray(reader.width * reader.height * 4);
  const frames: { pixels: Uint8ClampedArray; delayMs: number; disposal: number }[] = [];
  for (let i = 0; i < reader.numFrames(); i++) {
    const info = reader.frameInfo(i);
    reader.decodeAndBlitFrameRGBA(i, screen); // draws over what's there; transparent pixels are skipped
    frames.push({ pixels: screen.slice(), delayMs: info.delay * 10, disposal: info.disposal });
  }
  return { reader, frames };
}

const pixel = (img: Uint8ClampedArray, width: number, x: number, y: number) =>
  Array.from(img.subarray((y * width + x) * 4, (y * width + x) * 4 + 3));

test("is a looping GIF the size of the photo", () => {
  const { reader } = play(encodeGif(job()));
  expect([reader.width, reader.height]).toEqual([64, 48]);
  expect(reader.loopCount()).toBe(0); // forever
});

test("the sunglasses slide down and land where they were placed", () => {
  const { frames } = play(encodeGif(job()));
  const last = frames[frames.length - 1].pixels;
  // Inside the sunglasses: black. Their transparent corner: the photo shows through.
  expect(pixel(last, 64, 30, 21)).toEqual([0, 0, 0]);
  expect(pixel(last, 64, 26, 20)).not.toEqual([0, 0, 0]);
  // Above and below them: the photo.
  expect(pixel(last, 64, 30, 18)).not.toEqual([0, 0, 0]);
  expect(pixel(last, 64, 30, 25)).not.toEqual([0, 0, 0]);
  // The first frame has no sunglasses at all; a middle one has them partway down.
  const first = frames[0].pixels;
  for (let y = 0; y < 48; y++) expect(pixel(first, 64, 30, y)).not.toEqual([0, 0, 0]);
  const middle = frames[Math.floor(frames.length / 2)].pixels;
  const blackRows = Array.from({ length: 48 }, (_, y) => y).filter(
    (y) => pixel(middle, 64, 30, y).join() === "0,0,0",
  );
  expect(blackRows[0]).toBeGreaterThan(0);
  expect(blackRows[0]).toBeLessThan(20);
});

test("every frame keeps the rest of the photo intact", () => {
  const { frames } = play(encodeGif(job()));
  const first = frames[0].pixels;
  for (const { pixels } of frames)
    for (const [x, y] of [
      [0, 0],
      [63, 47],
      [5, 21],
      [60, 21],
    ])
      // well away from the sunglasses
      expect(pixel(pixels, 64, x, y)).toEqual(pixel(first, 64, x, y));
});

test("frames after the first are kept, not cleared, so the photo stays", () => {
  const { frames } = play(encodeGif(job()));
  expect(frames.slice(0, -1).every((f) => f.disposal !== 2)).toBe(true);
});

test("the held frames become one long frame with the same total time", () => {
  const { frames } = play(encodeGif(job()));
  const total = frames.reduce((sum, f) => sum + f.delayMs, 0);
  expect(total).toBe((SLIDE_FRAMES + HOLD_FRAMES) * FRAME_MS);
  expect(frames[frames.length - 1].delayMs).toBe((HOLD_FRAMES + 1) * FRAME_MS);
  expect(frames.length).toBeLessThanOrEqual(SLIDE_FRAMES);
});

test("is much smaller than storing every frame in full", () => {
  const big = (tops: number[]) => job({ x: 130, tops }, { background: photo(320, 240) });
  const delta = encodeGif(big(slideTops(100, 4))).byteLength;
  // The same GIF with every frame stored whole would hold the photo 30 times over.
  const oneFrame = encodeGif(big([100])).byteLength;
  expect(delta).toBeLessThan(oneFrame * 2);
});

test("merges frames that look the same", () => {
  const off = (top: number) => top < -10;
  const same = (a: number, b: number) => a === b || (off(a) && off(b));
  expect(mergeFrames([-20, -15, -5, 0, 0, 0], 100, same)).toEqual([
    { state: -20, delay: 200 },
    { state: -5, delay: 100 },
    { state: 0, delay: 300 },
  ]);
});

test("sunglasses hanging off the edge of the photo are cut off, not wrapped", () => {
  const { frames } = play(encodeGif(job({ x: 58 })));
  const last = frames[frames.length - 1].pixels;
  expect(pixel(last, 64, 62, 21)).toEqual([0, 0, 0]);
  expect(pixel(last, 64, 1, 22)).not.toEqual([0, 0, 0]); // the next row's start is untouched
});

test("the sunglasses are scaled up pixel by pixel, without a big canvas", () => {
  // The 12×4 sunglasses at twice their size: each pixel becomes a crisp 2×2 block.
  const { frames } = play(encodeGif(job({ size: { width: 24, height: 8 } })));
  const last = frames[frames.length - 1].pixels;
  const black = [0, 0, 0];
  // Top-left corner is transparent in the image, so its 2×2 block shows the photo.
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ])
    expect(pixel(last, 64, 26 + dx, 20 + dy)).not.toEqual(black);
  expect(pixel(last, 64, 28, 20)).toEqual(black);
  expect(pixel(last, 64, 26, 22)).toEqual(black);
  // They reach 24 pixels across and 8 down, and no further.
  expect(pixel(last, 64, 26 + 21, 27)).toEqual(black);
  expect(pixel(last, 64, 26 + 23, 27)).not.toEqual(black); // bottom-right corner
  expect(pixel(last, 64, 26 + 24, 24)).not.toEqual(black);
  expect(pixel(last, 64, 30, 28)).not.toEqual(black);
});

test("the box turned sunglasses fit in", () => {
  expect(turnedSize({ width: 12, height: 4 }, 0)).toEqual({ width: 12, height: 4 });
  expect(turnedSize({ width: 12, height: 4 }, Math.PI / 2)).toEqual({ width: 4, height: 12 });
  // 45°: (12 + 4) / √2 ≈ 11.3 each way, rounded up.
  expect(turnedSize({ width: 12, height: 4 }, Math.PI / 4)).toEqual({ width: 12, height: 12 });
});

test("turned sunglasses are drawn turned", () => {
  // A quarter turn: the 12×4 sunglasses stand 4 wide and 12 tall in a 4×12 box at (30, 10).
  const turned = job({ angle: Math.PI / 2, x: 30, tops: slideTops(10, 12) });
  const { frames } = play(encodeGif(turned));
  const last = frames[frames.length - 1].pixels;
  const black = [0, 0, 0];
  // The image's transparent corners are now the box's corners.
  for (const [x, y] of [
    [30, 10],
    [33, 10],
    [30, 21],
    [33, 21],
  ])
    expect(pixel(last, 64, x, y)).not.toEqual(black);
  expect(pixel(last, 64, 31, 10)).toEqual(black);
  expect(pixel(last, 64, 30, 15)).toEqual(black);
  expect(pixel(last, 64, 33, 20)).toEqual(black);
  // Nothing outside the 4×12 box.
  expect(pixel(last, 64, 29, 15)).not.toEqual(black);
  expect(pixel(last, 64, 34, 15)).not.toEqual(black);
  expect(pixel(last, 64, 31, 22)).not.toEqual(black);
});

test("not turning gives the same GIF as before turning existed", () => {
  const level = encodeGif(job());
  const tiny = encodeGif(job({ angle: 1e-12 }));
  expect(tiny).toEqual(level);
});

test("several pairs slide in together, each where it was put", () => {
  const two = job({}, { glasses: [pair({ x: 4 }), pair({ x: 44, tops: slideTops(30, 4) })] });
  const { frames } = play(encodeGif(two));
  const last = frames[frames.length - 1].pixels;
  const black = [0, 0, 0];
  expect(pixel(last, 64, 6, 21)).toEqual(black); // the first pair, at (4, 20)
  expect(pixel(last, 64, 46, 31)).toEqual(black); // the second, at (44, 30)
  expect(pixel(last, 64, 30, 21)).not.toEqual(black); // nothing in between
  expect(pixel(last, 64, 6, 31)).not.toEqual(black);
  // They start together, above the photo, and arrive in the same frame.
  const first = frames[0].pixels;
  expect(pixel(first, 64, 6, 21)).not.toEqual(black);
  expect(pixel(first, 64, 46, 31)).not.toEqual(black);
});

test("overlapping pairs: the later one is on top", () => {
  // A second pair with only its transparent corners over the first's middle shows the first.
  const both = job({}, { glasses: [pair(), pair({ x: 26 + 10 })] });
  const { frames } = play(encodeGif(both));
  const last = frames[frames.length - 1].pixels;
  expect(pixel(last, 64, 36, 20)).toEqual([0, 0, 0]); // second's transparent corner, first's black
  expect(pixel(last, 64, 40, 21)).toEqual([0, 0, 0]); // the second pair itself
});

test("a GIF needs at least one pair of sunglasses", () => {
  expect(() => encodeGif(job({}, { glasses: [] }))).toThrow();
});
