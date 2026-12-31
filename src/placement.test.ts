import {
  centerOf,
  defaultPlacement,
  MIN_PINCH_WIDTH,
  pinch,
  placeOnEyes,
  SUNGLASSES_IMAGE,
  type Placement,
} from "./placement";

// Where each lens center ends up on the photo for a given placement, turned around its center.
function lensCenters(p: Placement) {
  const scale = p.width / SUNGLASSES_IMAGE.width;
  const center = centerOf(p);
  const at = (imageX: number) => {
    const dx = (imageX - SUNGLASSES_IMAGE.width / 2) * scale;
    const dy = (SUNGLASSES_IMAGE.lensCenterY - SUNGLASSES_IMAGE.height / 2) * scale;
    const [cos, sin] = [Math.cos(p.angle), Math.sin(p.angle)];
    return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
  };
  return { left: at(SUNGLASSES_IMAGE.leftLensX), right: at(SUNGLASSES_IMAGE.rightLensX) };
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

test("a level head gets level sunglasses", () => {
  expect(placeOnEyes({ left: { x: 0.4, y: 0.5 }, right: { x: 0.6, y: 0.5 } }, 100, 100).angle).toBe(
    0,
  );
});

test("a tilted head gets sunglasses turned to match, with a lens over each eye", () => {
  // Right eye 20px lower than the left, 40px apart: tilted about 26.6° clockwise.
  const p = placeOnEyes({ left: { x: 0.3, y: 0.4 }, right: { x: 0.7, y: 0.6 } }, 100, 100);
  expect(p.angle).toBeCloseTo(Math.atan2(20, 40));
  const lenses = lensCenters(p);
  expect(lenses.left.x).toBeCloseTo(30);
  expect(lenses.left.y).toBeCloseTo(40);
  expect(lenses.right.x).toBeCloseTo(70);
  expect(lenses.right.y).toBeCloseTo(60);
});

test("the default spot is centered and inside the photo", () => {
  const p = defaultPlacement(128, 160);
  expect(p.x + p.width / 2).toBeCloseTo(64);
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.y).toBeGreaterThanOrEqual(0);
});

describe("pinch", () => {
  const start = { x: 100, y: 50, width: 80, angle: 0 };

  test("spreading the fingers to twice as far apart doubles the size around the point between them", () => {
    const p = pinch(
      start,
      [
        { x: 120, y: 60 },
        { x: 160, y: 60 },
      ],
      [
        { x: 100, y: 60 },
        { x: 180, y: 60 },
      ],
    );
    expect(p.width).toBeCloseTo(160);
    // The point between the fingers (140, 60) was 40px right of the left edge; now it's 80px.
    expect(p.x).toBeCloseTo(60);
    expect(p.y).toBeCloseTo(40);
  });

  test("moving both fingers together moves the sunglasses with them", () => {
    const p = pinch(
      start,
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
      ],
      [
        { x: 30, y: 20 },
        { x: 80, y: 20 },
      ],
    );
    expect(p.x).toBeCloseTo(130);
    expect(p.y).toBeCloseTo(70);
    expect(p.width).toBe(80);
  });

  test("doesn't shrink them below the smallest size", () => {
    const p = pinch(
      start,
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      [
        { x: 49, y: 0 },
        { x: 51, y: 0 },
      ],
    );
    expect(p.width).toBe(MIN_PINCH_WIDTH);
  });

  test("twisting the fingers turns the sunglasses by the same amount, around the point between them", () => {
    // A quarter turn clockwise around (140, 60), fingers staying as far apart.
    const p = pinch(
      start,
      [
        { x: 120, y: 60 },
        { x: 160, y: 60 },
      ],
      [
        { x: 140, y: 40 },
        { x: 140, y: 80 },
      ],
    );
    expect(p.angle).toBeCloseTo(Math.PI / 2);
    expect(p.width).toBeCloseTo(80);
    // Its center turned a quarter around (140, 60).
    const before = centerOf(start);
    const after = centerOf(p);
    expect(after.x).toBeCloseTo(140 - (before.y - 60));
    expect(after.y).toBeCloseTo(60 + (before.x - 140));
  });

  test("fingers that start on the same spot don't change anything", () => {
    const p = pinch(
      start,
      [
        { x: 10, y: 10 },
        { x: 10, y: 10 },
      ],
      [
        { x: 0, y: 10 },
        { x: 20, y: 10 },
      ],
    );
    expect(p).toEqual(start);
  });
});
