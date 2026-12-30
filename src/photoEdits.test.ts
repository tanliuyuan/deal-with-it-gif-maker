import {
  clampToPhoto,
  cropPixels,
  flip,
  isSquareCrop,
  isUnedited,
  NO_EDITS,
  rotate,
  rotatedSize,
  squareCrop,
  squareCropAt,
  type Edits,
  type Rect,
} from "./photoEdits";

// Where a point on the original photo (as fractions) ends up after the edits' rotation and flip.
function movePoint(edits: Edits, [u, v]: [number, number]): [number, number] {
  let p: [number, number] = [u, v];
  for (let r = 0; r < edits.rotation; r += 90) p = [1 - p[1], p[0]]; // a quarter turn clockwise
  return edits.flipped ? [1 - p[0], p[1]] : p;
}

const crop: Rect = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
const start: Edits = { ...NO_EDITS, crop };

test("rotating turns the photo a quarter turn each way and back again", () => {
  expect(rotate(start, "right").rotation).toBe(90);
  expect(rotate(start, "left").rotation).toBe(270);
  expect(rotate(rotate(start, "right"), "left")).toEqual(start);
  const fourTurns = [1, 2, 3, 4].reduce((e) => rotate(e, "right"), start);
  expect(fourTurns.rotation).toBe(0);
  expect(fourTurns.crop.x).toBeCloseTo(crop.x);
  expect(fourTurns.crop.y).toBeCloseTo(crop.y);
});

test("the crop turns with the photo and keeps covering the same part of it", () => {
  const turned = rotate(start, "right");
  // The crop's top-left corner on the original is its top-right corner after a clockwise turn.
  const [x, y] = movePoint(turned, [crop.x, crop.y]);
  expect(turned.crop.x + turned.crop.width).toBeCloseTo(x);
  expect(turned.crop.y).toBeCloseTo(y);
  expect([turned.crop.width, turned.crop.height]).toEqual([crop.height, crop.width]);
});

test("flipping mirrors the crop and flipping twice undoes it", () => {
  const flipped = flip(start);
  expect(flipped.flipped).toBe(true);
  expect(flipped.crop.x).toBeCloseTo(1 - crop.x - crop.width);
  expect(flip(flipped)).toEqual(start);
});

test("rotating a flipped photo turns the way you see it, not the way it's stored", () => {
  // Rotate right after a flip must look the same as a flip after rotating left... underneath.
  const flipThenRight = rotate(flip(NO_EDITS), "right");
  const point: [number, number] = [0.2, 0.1];
  // What the person sees: the flipped photo, turned clockwise.
  const seen = movePoint(flip(NO_EDITS), point);
  const expected: [number, number] = [1 - seen[1], seen[0]];
  const actual = movePoint(flipThenRight, point);
  expect(actual[0]).toBeCloseTo(expected[0]);
  expect(actual[1]).toBeCloseTo(expected[1]);
});

test("a quarter turn swaps width and height", () => {
  expect(rotatedSize({ width: 400, height: 300 }, 90)).toEqual({ width: 300, height: 400 });
  expect(rotatedSize({ width: 400, height: 300 }, 180)).toEqual({ width: 400, height: 300 });
});

test("a square crop is the biggest centered square, square in pixels", () => {
  const size = { width: 400, height: 300 };
  const square = squareCrop(size);
  const px = cropPixels(size, square);
  expect(px).toEqual({ x: 50, y: 0, width: 300, height: 300 });
});

test("crop pixels stay inside the photo", () => {
  const px = cropPixels({ width: 100, height: 100 }, { x: 0.95, y: 0.95, width: 0.2, height: 0.2 });
  expect(px.x + px.width).toBeLessThanOrEqual(100);
  expect(px.y + px.height).toBeLessThanOrEqual(100);
});

test("knows when nothing was changed", () => {
  expect(isUnedited(NO_EDITS)).toBe(true);
  expect(isUnedited(flip(NO_EDITS))).toBe(false);
  expect(isUnedited(flip(flip(NO_EDITS)))).toBe(true);
});

test("a crop that strays off the photo is pulled back inside", () => {
  expect(clampToPhoto({ x: -0.5, y: 0.9, width: 0.4, height: 0.3 })).toEqual({
    x: 0,
    y: 0.7,
    width: 0.4,
    height: 0.3,
  });
  expect(clampToPhoto({ x: 0, y: 0, width: 2, height: 0 }).width).toBe(1);
});

test("a square crop dragged too wide stays square and inside the photo", () => {
  const size = { width: 400, height: 300 };
  // 0.9 of the width would be 360px, taller than the photo.
  const crop = squareCropAt(size, { x: 0.05, y: 0, width: 0.9 });
  expect(cropPixels(size, crop)).toEqual({ x: 20, y: 0, width: 300, height: 300 });
  expect(isSquareCrop(size, crop)).toBe(true);
});

test("knows a square crop when it sees one", () => {
  const size = { width: 400, height: 300 };
  expect(isSquareCrop(size, squareCrop(size))).toBe(true);
  expect(isSquareCrop(size, { x: 0, y: 0, width: 0.5, height: 0.5 })).toBe(false);
  // The whole photo isn't a square crop, even when the photo is square.
  expect(isSquareCrop({ width: 300, height: 300 }, { x: 0, y: 0, width: 1, height: 1 })).toBe(
    false,
  );
});
