import {
  closestAvailable,
  gifSize,
  isGifSizeAvailable,
  MAX_GIF_SIDE,
  originalLabel,
} from "./gifSize";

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

test("Original is capped at Full HD and called Max when the photo is bigger", () => {
  const phone = { width: 8064, height: 6048 }; // a 48 MP phone photo
  expect(gifSize(phone, "original")).toEqual({ width: MAX_GIF_SIDE, height: 1440 });
  expect(originalLabel(phone)).toBe("Max");
  expect(originalLabel(portrait)).toBe("Original");
});
