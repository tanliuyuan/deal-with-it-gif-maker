export type Point = { x: number; y: number };

/** The most pairs of sunglasses: one per face, for up to this many faces. */
export const MAX_FACES = 3;

/** Eye centers as fractions (0 to 1) of the photo's width and height. */
export type Eyes = { left: Point; right: Point };

/**
 * Where to put the sunglasses, in pixels from the photo's top-left corner as shown on the page.
 * `x` and `y` are the top-left corner before turning; they're turned `angle` radians (clockwise on
 * screen) around their center, as CSS `translate(x, y) rotate(angle)` does.
 */
export type Placement = { x: number; y: number; width: number; angle: number };

// Measured from public/images/sunglasses.png. Update these if that image changes.
export const SUNGLASSES_IMAGE = {
  width: 240,
  height: 38,
  leftLensX: 108,
  rightLensX: 198,
  lensCenterY: 20,
};

/** Height of the sunglasses for a width. */
export const heightFor = (width: number) =>
  (width / SUNGLASSES_IMAGE.width) * SUNGLASSES_IMAGE.height;

const turn = (p: Point, angle: number): Point => ({
  x: p.x * Math.cos(angle) - p.y * Math.sin(angle),
  y: p.x * Math.sin(angle) + p.y * Math.cos(angle),
});

/** The placement whose center is at `center`. */
function centeredAt(center: Point, width: number, angle: number): Placement {
  return { x: center.x - width / 2, y: center.y - heightFor(width) / 2, width, angle };
}

/** The sunglasses' center. */
export const centerOf = (p: Placement): Point => ({
  x: p.x + p.width / 2,
  y: p.y + heightFor(p.width) / 2,
});

/**
 * Sizes and positions the sunglasses so the point between the lenses sits between the eyes. They're
 * always placed level: the detector's eye points aren't precise enough to tilt them well, so turning
 * is left to the person.
 */
export function placeOnEyes(eyes: Eyes, photoWidth: number, photoHeight: number): Placement {
  const left = { x: eyes.left.x * photoWidth, y: eyes.left.y * photoHeight };
  const right = { x: eyes.right.x * photoWidth, y: eyes.right.y * photoHeight };
  const { leftLensX, rightLensX, lensCenterY } = SUNGLASSES_IMAGE;

  // Scale so the lens-to-lens distance matches the eye-to-eye distance.
  const scale = Math.hypot(right.x - left.x, right.y - left.y) / (rightLensX - leftLensX);
  const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  return {
    x: middle.x - ((leftLensX + rightLensX) / 2) * scale,
    y: middle.y - lensCenterY * scale,
    width: SUNGLASSES_IMAGE.width * scale,
    angle: 0,
  };
}

/** Where the sunglasses start when there's no face to put them on: centered, a third of the way down. */
export function defaultPlacement(photoWidth: number, photoHeight: number): Placement {
  const width = photoWidth / 2;
  return centeredAt({ x: photoWidth / 2, y: photoHeight / 3 }, width, 0);
}

/** The smallest the sunglasses can be pinched down to, in pixels wide. */
export const MIN_PINCH_WIDTH = 24;

/**
 * Where the sunglasses go when two fingers move from `from` to `to`: resized by how much the
 * fingers spread or close and turned as much as they twist, around the point between them, and
 * moved along with that point.
 */
export function pinch(start: Placement, from: [Point, Point], to: [Point, Point]): Placement {
  const before = { x: from[1].x - from[0].x, y: from[1].y - from[0].y };
  const after = { x: to[1].x - to[0].x, y: to[1].y - to[0].y };
  const distance = Math.hypot(before.x, before.y);
  if (distance === 0) return start;
  const width = Math.max(MIN_PINCH_WIDTH, (start.width * Math.hypot(after.x, after.y)) / distance);
  const scale = width / start.width;
  const twist = Math.atan2(after.y, after.x) - Math.atan2(before.y, before.x);
  const fromMiddle = { x: (from[0].x + from[1].x) / 2, y: (from[0].y + from[1].y) / 2 };
  const toMiddle = { x: (to[0].x + to[1].x) / 2, y: (to[0].y + to[1].y) / 2 };
  const center = centerOf(start);
  const offset = turn({ x: center.x - fromMiddle.x, y: center.y - fromMiddle.y }, twist);
  return centeredAt(
    { x: toMiddle.x + offset.x * scale, y: toMiddle.y + offset.y * scale },
    width,
    start.angle + twist,
  );
}

/** How far an element is turned, from its CSS transform. 0 if the browser can't say. */
function angleOf(element: Element): number {
  try {
    const { a, b } = new DOMMatrix(getComputedStyle(element).transform);
    return Math.atan2(b, a);
  } catch {
    return 0;
  }
}

/**
 * Where the sunglasses element is now, relative to `photo` (its on-screen box). Read from the
 * screen, so it's right however the element was moved, scaled or turned.
 */
export function measure(sunglasses: Element, photo: DOMRect): Placement {
  const box = sunglasses.getBoundingClientRect();
  const angle = angleOf(sunglasses);
  // A turned box's bounding box is width·|cos| + height·|sin| wide.
  const ratio = SUNGLASSES_IMAGE.height / SUNGLASSES_IMAGE.width;
  const width = box.width / (Math.abs(Math.cos(angle)) + ratio * Math.abs(Math.sin(angle)));
  const center = {
    x: box.left + box.width / 2 - photo.left,
    y: box.top + box.height / 2 - photo.top,
  };
  return centeredAt(center, width, angle);
}
