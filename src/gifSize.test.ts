import { closestAvailable, gifSize, isGifSizeAvailable, originalLabel } from "./gifSize";
import { MAX_CANVAS_SIDE } from "./photoEdits";

const landscape = { width: 1600, height: 1200 };
const portrait = { width: 1535, height: 1920 };

test("each size caps the photo's longer side and keeps its shape", () => {
  expect(gifSize(landscape, "emoji")).toEqual({ width: 128, height: 96 });
  expect(gifSize(landscape, "medium")).toEqual({ width: 480, height: 360 });
  expect(gifSize(portrait, "small")).toEqual({ width: 205, height: 256 });
  expect(gifSize(portrait, "large")).toEqual({ width: 640, height: 800 });
});

test("original keeps the photo's own size", () => {
  expect(gifSize(portrait, "original")).toEqual(portrait);
});

test("never scales a photo up", () => {
  const tiny = { width: 100, height: 80 };
  expect(gifSize(tiny, "large")).toEqual(tiny);
  expect(isGifSizeAvailable(tiny, "emoji")).toBe(false);
  expect(isGifSizeAvailable(tiny, "original")).toBe(true);
});

test("a size the photo is too small for falls back to the next smaller one", () => {
  const photo = { width: 600, height: 400 }; // Large (800) would be bigger than the photo
  expect(closestAvailable(photo, "large")).toBe("medium");
  expect(closestAvailable(photo, "small")).toBe("small");
  expect(closestAvailable({ width: 100, height: 100 }, "medium")).toBe("original");
});

test("Original keeps a 12 MP photo whole, and scales down a 48 MP one (called Max)", () => {
  const twelve = { width: 4032, height: 3024 };
  expect(gifSize(twelve, "original")).toEqual(twelve);
  expect(originalLabel(twelve)).toBe("Original");
  const fortyEight = { width: 8064, height: 6048 };
  const max = gifSize(fortyEight, "original");
  expect(max.width * max.height).toBeLessThanOrEqual(16_000_000);
  expect(max.width / max.height).toBeCloseTo(8064 / 6048, 2);
  expect(originalLabel(fortyEight)).toBe("Max");
});

test("a long panorama under the pixel cap still gets its longest side capped (called Max)", () => {
  const panorama = { width: 70_000, height: 200 }; // 14 MP, but far wider than a canvas can be
  const max = gifSize(panorama, "original");
  // Scaled to fit 16,384px wide, rounded down: 200 × 16,384 / 70,000 = 46.8.
  expect(max).toEqual({ width: MAX_CANVAS_SIDE, height: 46 });
  expect(originalLabel(panorama)).toBe("Max");
});
