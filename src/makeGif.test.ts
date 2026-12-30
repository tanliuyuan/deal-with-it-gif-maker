import { HOLD_FRAMES, SLIDE_FRAMES, slideTops } from "./makeGif";

test("the sunglasses slide from just above the photo to where they were placed, then hold", () => {
  const tops = slideTops(150, 40);
  expect(tops).toHaveLength(SLIDE_FRAMES + HOLD_FRAMES);
  expect(tops[0]).toBe(-40); // fully above the photo
  expect(tops[SLIDE_FRAMES - 1]).toBe(150);
  expect(tops.slice(SLIDE_FRAMES)).toEqual(Array(HOLD_FRAMES).fill(150));
  // Always moving down while sliding.
  for (let i = 1; i < SLIDE_FRAMES; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1]);
});

test("the same number of frames at any size", () => {
  expect(slideTops(30, 8)).toHaveLength(slideTops(600, 160).length);
});
