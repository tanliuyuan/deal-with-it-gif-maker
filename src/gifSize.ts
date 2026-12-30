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

/** The GIF's size for a photo: scaled down so the longer edge fits, never scaled up. */
export function gifSize(photo: Size, id: GifSizeId): Size {
  const { longestSide } = GIF_SIZES.find((s) => s.id === id)!;
  const scale =
    longestSide === null ? 1 : Math.min(1, longestSide / Math.max(photo.width, photo.height));
  return {
    width: Math.max(1, Math.round(photo.width * scale)),
    height: Math.max(1, Math.round(photo.height * scale)),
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
