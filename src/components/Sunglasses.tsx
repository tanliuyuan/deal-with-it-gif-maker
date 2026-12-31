import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import Moveable, { makeAble } from "react-moveable";
import { centerOf, measure, pinch, type Placement, type Point } from "../placement";

/** Marks each pair's element, so a pinch can find the pair nearest the fingers. */
const PAIR_ATTRIBUTE = "data-sunglasses";

/**
 * A × button just outside the top-right corner of the handles, turning with them. `onClick` is
 * read when pressed, so the able can be made once.
 */
function removeButton(onClick: RefObject<(() => void) | undefined>) {
  return makeAble("removable", {
    render(moveable: Moveable, React: { createElement: (...args: unknown[]) => unknown }) {
      // The top-right corner, measured from the control box this is drawn in (getRect() measures
      // from the photo, which counted the pair's position twice).
      const { pos2 } = (moveable as unknown as { state: { pos2: number[] } }).state;
      const { rotation } = moveable.getRect();
      return React.createElement(
        "button",
        {
          key: "remove",
          type: "button",
          className: "remove-sunglasses",
          "aria-label": "Remove these sunglasses",
          style: {
            transform: `translate(${pos2[0]}px, ${pos2[1]}px) rotate(${rotation}deg) translate(6px, -32px)`,
          },
          // Moveable's gestures on its handles swallow the click after a tap, so a tap removes on
          // pointerup. Click still works from the keyboard.
          onPointerDown: (e: PointerEvent) => e.stopPropagation(),
          onPointerUp: () => onClick.current?.(),
          onClick: () => onClick.current?.(),
        },
        "×",
      );
    },
  });
}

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
   * Where a two-finger pinch resizes and turns them: the photo, so the fingers don't have to land
   * on the sunglasses themselves. Its top-left corner must be where the sunglasses are positioned
   * from. With several pairs, the pinch moves the one nearest the fingers.
   */
  pinchArea: RefObject<HTMLElement | null>;
  /** Removes this pair. Leave it out to show no × (for the last pair left). */
  onRemove?: () => void;
};

const Sunglasses = forwardRef<HTMLImageElement, Props>(
  ({ placement, onUserMove, pinchArea, onRemove }, ref) => {
    const moveableRef = useRef<Moveable>(null);
    const target = useRef<HTMLImageElement>(null);
    useImperativeHandle(ref, () => target.current!, []);
    const onRemoveRef = useRef(onRemove);
    const removable = useMemo(() => removeButton(onRemoveRef), []);
    // Read by the pinch listeners, which are added once.
    const onUserMoveRef = useRef(onUserMove);
    useEffect(() => {
      onUserMoveRef.current = onUserMove;
      onRemoveRef.current = onRemove;
    });

    // Placing them by code: set the size and position directly, then tell Moveable they moved.
    useLayoutEffect(() => {
      const el = target.current;
      if (!el || !placement) return;
      place(el, placement);
      moveableRef.current?.updateRect();
    }, [placement, target]);

    // Pinching anywhere on the photo resizes the sunglasses, and twisting turns them. Moveable's own
    // pinch only works when both fingers start on the sunglasses, which are often too small for that.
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
        const from: [Point, Point] = [touches.get(ids[0])!, touches.get(ids[1])!];
        // Only the pair nearest the point between the fingers follows them.
        const areaBox = area.getBoundingClientRect();
        const middle = { x: (from[0].x + from[1].x) / 2, y: (from[0].y + from[1].y) / 2 };
        const distance = (pair: Element) => {
          const c = centerOf(measure(pair, areaBox));
          return Math.hypot(c.x - middle.x, c.y - middle.y);
        };
        const pairs = [...area.querySelectorAll(`[${PAIR_ATTRIBUTE}]`)];
        if (pairs.some((pair) => distance(pair) < distance(el))) return;
        gesture = { start: measure(el, areaBox), from, ids };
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
        <img
          alt="Sunglasses"
          ref={target}
          {...{ [PAIR_ATTRIBUTE]: "" }}
          // Moveable measured it before it loaded and had a size.
          onLoad={() => moveableRef.current?.updateRect()}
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
        {/* After the image, so its ref is set when Moveable mounts and looks for its target. */}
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
            ables={[removable]}
            props={{ removable: !!onRemove }}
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
      </>
    );
  },
);
Sunglasses.displayName = "Sunglasses";

export default Sunglasses;
