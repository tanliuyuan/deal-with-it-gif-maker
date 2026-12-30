import { MAX_CANVAS_SIDE } from "./photoEdits";

export type Size = { width: number; height: number };

export type GifSizeId = "emoji" | "small" | "medium" | "large" | "original";

/** GIF size choices. `longestSide` caps the longer edge; null keeps the photo's own size. */
export const GIF_SIZES: { id: GifSizeId; label: string; longestSide: number | null }[] = [
  { id: "emoji", label: "Emoji", longestSide: 128 },
  { id: "small", label: "Small", longestSide: 256 },
  { id: "medium", label: "Medium", longestSide: 480 },
  { id: "large", label: "Large", longestSide: 800 },
  { id: "original", label: "Original", longestSide: null },
];

export const DEFAULT_GIF_SIZE: GifSizeId = "medium";

/**
 * The most pixels a GIF can have, even for "Original". iOS Safari refuses canvases over 16,777,216
 * pixels, so a bigger photo (like a 48 MP phone photo) is scaled down to this. 12 MP phone photos fit.
 */
export const MAX_GIF_PIXELS = 16_000_000;

const tooBig = (photo: Size) =>
  photo.width * photo.height > MAX_GIF_PIXELS ||
  Math.max(photo.width, photo.height) > MAX_CANVAS_SIDE;

/** "Original", or "Max" when the photo has more pixels, or a longer side, than a GIF can. */
export const originalLabel = (photo: Size) => (tooBig(photo) ? "Max" : "Original");

/** The GIF's size for a photo: scaled down so the longer edge fits, never scaled up. */
export function gifSize(photo: Size, id: GifSizeId): Size {
  const { longestSide } = GIF_SIZES.find((s) => s.id === id)!;
  const scale =
    longestSide === null
      ? // "Original" is the photo's own size, unless that's over MAX_GIF_PIXELS or a side is over
        // MAX_CANVAS_SIDE (a long panorama).
        Math.min(
          1,
          Math.sqrt(MAX_GIF_PIXELS / (photo.width * photo.height)),
          MAX_CANVAS_SIDE / Math.max(photo.width, photo.height),
        )
      : Math.min(1, longestSide / Math.max(photo.width, photo.height));
  // Round down when capping "Original", so the result never goes over a cap.
  const round = longestSide === null ? Math.floor : Math.round;
  return {
    width: Math.max(1, round(photo.width * scale)),
    height: Math.max(1, round(photo.height * scale)),
  };
}

/** A size is offered only if it's smaller than the photo, so no two choices give the same GIF. */
export function isGifSizeAvailable(photo: Size, id: GifSizeId): boolean {
  const { longestSide } = GIF_SIZES.find((s) => s.id === id)!;
  return longestSide === null || longestSide < Math.max(photo.width, photo.height);
}

/** The chosen size, or the next smaller one that's available for this photo. */
export function closestAvailable(photo: Size, id: GifSizeId): GifSizeId {
  const index = GIF_SIZES.findIndex((s) => s.id === id);
  for (let i = index; i >= 0; i--) {
    if (isGifSizeAvailable(photo, GIF_SIZES[i].id)) return GIF_SIZES[i].id;
  }
  return "original";
}
