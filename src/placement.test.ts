import { defaultPlacement, placeOnEyes, SUNGLASSES_IMAGE } from "./placement";

// Where each lens center ends up on the photo for a given placement.
function lensCenters(p: { x: number; y: number; width: number }) {
  const scale = p.width / SUNGLASSES_IMAGE.width;
  const y = p.y + SUNGLASSES_IMAGE.lensCenterY * scale;
  return {
    left: { x: p.x + SUNGLASSES_IMAGE.leftLensX * scale, y },
    right: { x: p.x + SUNGLASSES_IMAGE.rightLensX * scale, y },
  };
}

test("puts each lens over an eye", () => {
  // Eyes at (40, 50) and (80, 50) on a 128×160 photo.
  const eyes = { left: { x: 40 / 128, y: 50 / 160 }, right: { x: 80 / 128, y: 50 / 160 } };
  const lenses = lensCenters(placeOnEyes(eyes, 128, 160));
  expect(lenses.left.x).toBeCloseTo(40);
  expect(lenses.right.x).toBeCloseTo(80);
  expect(lenses.left.y).toBeCloseTo(50);
});

test("scales with the distance between the eyes", () => {
  const near = placeOnEyes({ left: { x: 0.4, y: 0.5 }, right: { x: 0.6, y: 0.5 } }, 100, 100);
  const far = placeOnEyes({ left: { x: 0.2, y: 0.5 }, right: { x: 0.8, y: 0.5 } }, 100, 100);
  expect(far.width).toBeCloseTo(near.width * 3);
});

test("a tilted head centers the sunglasses between the eyes", () => {
  const p = placeOnEyes({ left: { x: 0.3, y: 0.4 }, right: { x: 0.7, y: 0.6 } }, 100, 100);
  const lenses = lensCenters(p);
  expect((lenses.left.x + lenses.right.x) / 2).toBeCloseTo(50);
  expect(lenses.left.y).toBeCloseTo(50);
});

test("the default spot is centered and inside the photo", () => {
  const p = defaultPlacement(128, 160);
  expect(p.x + p.width / 2).toBeCloseTo(64);
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.y).toBeGreaterThanOrEqual(0);
});
