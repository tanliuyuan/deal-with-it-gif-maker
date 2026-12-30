export type Point = { x: number; y: number };

/** Eye centers as fractions (0 to 1) of the photo's width and height. */
export type Eyes = { left: Point; right: Point };

/** Where to put the sunglasses, in pixels from the photo's top-left corner as shown on the page. */
export type Placement = { x: number; y: number; width: number };

// Measured from public/images/sunglasses.png. Update these if that image changes.
export const SUNGLASSES_IMAGE = {
  width: 240,
  height: 38,
  leftLensX: 108,
  rightLensX: 198,
  lensCenterY: 20,
};

/** Sizes and positions the sunglasses so each lens sits over an eye. */
export function placeOnEyes(eyes: Eyes, photoWidth: number, photoHeight: number): Placement {
  const left = { x: eyes.left.x * photoWidth, y: eyes.left.y * photoHeight };
  const right = { x: eyes.right.x * photoWidth, y: eyes.right.y * photoHeight };
  const { width, leftLensX, rightLensX, lensCenterY } = SUNGLASSES_IMAGE;

  // Scale so the lens-to-lens distance matches the eye-to-eye distance.
  const scale = Math.hypot(right.x - left.x, right.y - left.y) / (rightLensX - leftLensX);
  const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  return {
    x: middle.x - ((leftLensX + rightLensX) / 2) * scale,
    y: middle.y - lensCenterY * scale,
    width: width * scale,
  };
}

/** Where the sunglasses start when there's no face to put them on: centered, a third of the way down. */
export function defaultPlacement(photoWidth: number, photoHeight: number): Placement {
  const width = photoWidth / 2;
  const height = (width / SUNGLASSES_IMAGE.width) * SUNGLASSES_IMAGE.height;
  return { x: (photoWidth - width) / 2, y: photoHeight / 3 - height / 2, width };
}
