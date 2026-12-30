import { forwardRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import Moveable from "react-moveable";

const Sunglasses = forwardRef<HTMLImageElement, { width: number }>((props, ref) => {
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: "-2.5rem",
          left: "50%",
          transform: "translateX(-50%)",
          background: "rgba(255, 255, 255, 0.95)",
          padding: "0.6rem 1.2rem",
          borderRadius: "12px",
          fontSize: "0.85rem",
          color: "#1a1a1a",
          fontWeight: "600",
          boxShadow: "0 4px 15px rgba(0, 0, 0, 0.15)",
          whiteSpace: "nowrap",
          zIndex: 10,
          border: "1px solid rgba(6, 182, 212, 0.2)",
          backdropFilter: "blur(10px)",
        }}
      >
        🔧 Drag and resize the sunglasses to position them perfectly
      </div>

      <Moveable
        flushSync={flushSync}
        target={ref as RefObject<HTMLImageElement>}
        draggable={true}
        scalable={true}
        pinchable={true}
        keepRatio={true}
        onDrag={(e) => {
          e.target.style.transform = e.transform;
        }}
        onScale={(e) => {
          e.target.style.transform = e.drag.transform;
        }}
      ></Moveable>

      <img
        alt="Sunglasses"
        className="img-fluid"
        ref={ref}
        src={`${import.meta.env.BASE_URL}images/sunglasses.png`}
        width={props.width}
        style={{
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
