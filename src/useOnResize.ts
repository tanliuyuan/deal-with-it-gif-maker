import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { Size } from "./gifSize";

/**
 * Calls `onResize` with an image's size on screen when it's first shown and whenever that size
 * changes (the window is resized, a phone is turned, a new picture loads). Sizes of zero, while
 * the image is hidden, are skipped. `active` says whether the image is on the page.
 */
export function useOnResize(
  ref: RefObject<HTMLImageElement | null>,
  active: boolean,
  onResize: (size: Size) => void,
) {
  const callback = useRef(onResize);
  useLayoutEffect(() => {
    callback.current = onResize;
  });
  useEffect(() => {
    const image = ref.current;
    if (!active || !image) return;
    // The observer's own measurement, not `image.width`: a hidden image reports its natural width.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) callback.current({ width, height });
    });
    observer.observe(image);
    return () => observer.disconnect();
  }, [ref, active]);
}
