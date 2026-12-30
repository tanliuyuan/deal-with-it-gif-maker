import { forwardRef, useLayoutEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import Moveable from "react-moveable";
import type { Placement } from "../placement";

type Props = {
  /** Where to put the sunglasses. Null hides them until the photo has loaded. */
  placement: Placement | null;
  /** Called when the person starts dragging or resizing them. */
  onUserMove: () => void;
};

const Sunglasses = forwardRef<HTMLImageElement, Props>(({ placement, onUserMove }, ref) => {
  const moveableRef = useRef<Moveable>(null);
  const target = ref as RefObject<HTMLImageElement>;

  // Placing them by code: set the size and position directly, then tell Moveable they moved.
  useLayoutEffect(() => {
    const el = target.current;
    if (!el || !placement) return;
    el.style.width = `${placement.width}px`;
    el.style.transform = `translate(${placement.x}px, ${placement.y}px)`;
    moveableRef.current?.updateRect();
  }, [placement, target]);

  return (
    <>
      {placement && (
        <Moveable
          ref={moveableRef}
          flushSync={flushSync}
          target={target}
          draggable={true}
          scalable={true}
          pinchable={true}
          keepRatio={true}
          origin={false}
          renderDirections={["nw", "ne", "sw", "se"]}
          onDragStart={onUserMove}
          onScaleStart={onUserMove}
          onDrag={(e) => {
            e.target.style.transform = e.transform;
          }}
          onScale={(e) => {
            e.target.style.transform = e.drag.transform;
          }}
        />
      )}

      <img
        alt="Sunglasses"
        ref={ref}
        src={`${import.meta.env.BASE_URL}images/sunglasses.png`}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          maxWidth: "none",
          visibility: placement ? "visible" : "hidden",
          filter: "drop-shadow(0 4px 12px rgba(0, 0, 0, 0.25))",
          transition: "filter 0.2s ease",
          cursor: "move",
        }}
      />
    </>
  );
});
Sunglasses.displayName = "Sunglasses";

export default Sunglasses;
