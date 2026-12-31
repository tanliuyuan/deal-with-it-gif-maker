import { forwardRef, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import Moveable from "react-moveable";
import { measure, pinch, type Placement, type Point } from "../placement";

/** Puts the sunglasses element where a placement says. */
function place(el: HTMLElement, p: Placement) {
  el.style.width = `${p.width}px`;
  el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.angle}rad)`;
}

type Props = {
  /** Where to put the sunglasses. Null hides them until the photo has loaded. */
  placement: Placement | null;
  /** Called when the person starts dragging, resizing or turning them. */
  onUserMove: () => void;
  /**
   * Where a two-finger pinch resizes and turns them: the photo, so the fingers don't have to land on the
   * sunglasses themselves. Its top-left corner must be where the sunglasses are positioned from.
   */
  pinchArea: RefObject<HTMLElement | null>;
};

const Sunglasses = forwardRef<HTMLImageElement, Props>(
  ({ placement, onUserMove, pinchArea }, ref) => {
    const moveableRef = useRef<Moveable>(null);
    const target = ref as RefObject<HTMLImageElement>;
    // Read by the pinch listeners, which are added once.
    const onUserMoveRef = useRef(onUserMove);
    useEffect(() => {
      onUserMoveRef.current = onUserMove;
    });

    // Placing them by code: set the size and position directly, then tell Moveable they moved.
    useLayoutEffect(() => {
      const el = target.current;
      if (!el || !placement) return;
      place(el, placement);
      moveableRef.current?.updateRect();
    }, [placement, target]);

    // Pinching anywhere on the photo resizes the sunglasses, and twisting turns them. Moveable's own pinch only works when
    // both fingers start on the sunglasses, which are often too small for that.
    useEffect(() => {
      const area = pinchArea.current;
      if (!area) return;
      const touches = new Map<number, Point>();
      let gesture: { start: Placement; from: [Point, Point]; ids: [number, number] } | null = null;

      const at = (e: PointerEvent): Point => {
        const box = area.getBoundingClientRect();
        return { x: e.clientX - box.left, y: e.clientY - box.top };
      };
      const down = (e: PointerEvent) => {
        if (e.pointerType !== "touch") return;
        touches.set(e.pointerId, at(e));
        const el = target.current;
        if (touches.size !== 2 || !el) return;
        // The second finger is down: take over from any one-finger drag Moveable started.
        moveableRef.current?.stopDrag();
        const ids = [...touches.keys()] as [number, number];
        gesture = {
          start: measure(el, area.getBoundingClientRect()),
          from: [touches.get(ids[0])!, touches.get(ids[1])!],
          ids,
        };
        onUserMoveRef.current();
      };
      const move = (e: PointerEvent) => {
        if (!touches.has(e.pointerId)) return;
        touches.set(e.pointerId, at(e));
        const el = target.current;
        if (!gesture || !el) return;
        const to: [Point, Point] = [touches.get(gesture.ids[0])!, touches.get(gesture.ids[1])!];
        place(el, pinch(gesture.start, gesture.from, to));
        moveableRef.current?.updateRect();
      };
      const up = (e: PointerEvent) => {
        touches.delete(e.pointerId);
        if (gesture?.ids.includes(e.pointerId)) gesture = null;
      };

      // Capture, so the gesture is seen even when it starts on the sunglasses or a handle.
      area.addEventListener("pointerdown", down, true);
      area.addEventListener("pointermove", move, true);
      area.addEventListener("pointerup", up, true);
      area.addEventListener("pointercancel", up, true);
      return () => {
        area.removeEventListener("pointerdown", down, true);
        area.removeEventListener("pointermove", move, true);
        area.removeEventListener("pointerup", up, true);
        area.removeEventListener("pointercancel", up, true);
      };
    }, [pinchArea, target]);

    return (
      <>
        {placement && (
          <Moveable
            ref={moveableRef}
            flushSync={flushSync}
            target={target}
            draggable={true}
            scalable={true}
            rotatable={true}
            keepRatio={true}
            // Turning snaps to level within a few degrees, so straight is easy to get back to.
            snappable={true}
            snapRotationDegrees={[0, 180]}
            snapRotationThreshold={5}
            origin={false}
            renderDirections={["nw", "ne", "sw", "se"]}
            onDragStart={onUserMove}
            onScaleStart={onUserMove}
            onRotateStart={onUserMove}
            onDrag={(e) => {
              e.target.style.transform = e.transform;
            }}
            onScale={(e) => {
              e.target.style.transform = e.drag.transform;
            }}
            onRotate={(e) => {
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
  },
);
Sunglasses.displayName = "Sunglasses";

export default Sunglasses;
