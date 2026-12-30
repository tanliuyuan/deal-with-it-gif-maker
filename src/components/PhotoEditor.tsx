import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Moveable from "react-moveable";
import {
  clampToPhoto,
  flip,
  FULL,
  isSquareCrop,
  NO_EDITS,
  renderPreview,
  rotate,
  rotatedSize,
  squareCrop,
  squareCropAt,
  type Edits,
} from "../photoEdits";

type Props = {
  /** The original photo, before any edits. */
  photo: HTMLImageElement;
  edits: Edits;
  onApply: (edits: Edits) => void;
  onCancel: () => void;
};

type Shape = "free" | "square";

/** Rotate, flip and crop the photo. Shows the rotated photo with a crop box on top. */
const PhotoEditor = ({ photo, edits: initialEdits, onApply, onCancel }: Props) => {
  const natural = { width: photo.naturalWidth, height: photo.naturalHeight };
  const [edits, setEdits] = useState(initialEdits);
  // Reopening the editor on a square crop keeps it square when it's moved or resized.
  const [shape, setShape] = useState<Shape>(() =>
    isSquareCrop(rotatedSize(natural, initialEdits.rotation), initialEdits.crop)
      ? "square"
      : "free",
  );
  const [preview, setPreview] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [shown, setShown] = useState<{ width: number; height: number } | null>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const moveableRef = useRef<Moveable>(null);
  const rotated = rotatedSize(natural, edits.rotation);

  // Redraw the preview whenever the photo is turned or flipped.
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    renderPreview(photo, { ...edits, crop: FULL }).then(
      (next) => {
        if (cancelled) return URL.revokeObjectURL(next);
        url = next;
        setPreview(next);
      },
      (error: unknown) => {
        console.error("Couldn't draw the photo:", error);
        if (!cancelled) setPreviewFailed(true);
      },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // Only rotation and flip change the preview; the crop is drawn on top of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, edits.rotation, edits.flipped]);

  // Put the crop box where `edits.crop` says, and drop any move Moveable left on it.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || !shown) return;
    box.style.transform = "";
    box.style.left = `${edits.crop.x * shown.width}px`;
    box.style.top = `${edits.crop.y * shown.height}px`;
    box.style.width = `${edits.crop.width * shown.width}px`;
    box.style.height = `${edits.crop.height * shown.height}px`;
    moveableRef.current?.updateRect();
  }, [edits.crop, shown]);

  // After a drag or resize, read where the box ended up and store it as the crop.
  const readCrop = () => {
    const box = boxRef.current?.getBoundingClientRect();
    const image = previewRef.current?.getBoundingClientRect();
    if (!box || !image || !image.width || !image.height) return;
    const rect = {
      x: (box.left - image.left) / image.width,
      y: (box.top - image.top) / image.height,
      width: box.width / image.width,
    };
    // Measuring on screen can be a pixel off; a square crop must be exactly square in the photo.
    const crop =
      shape === "square"
        ? squareCropAt(rotated, rect)
        : clampToPhoto({ ...rect, height: box.height / image.height });
    setEdits((e) => ({ ...e, crop }));
  };

  const chooseShape = (next: Shape) => {
    setShape(next);
    setEdits((e) => ({ ...e, crop: next === "square" ? squareCrop(rotated) : FULL }));
  };

  const turn = (direction: "left" | "right") =>
    setEdits((e) => {
      const next = rotate(e, direction);
      // A square crop has to be re-fitted when the photo's shape changes.
      return shape === "square"
        ? { ...next, crop: squareCrop(rotatedSize(natural, next.rotation)) }
        : next;
    });

  return (
    <div className="photo-editor fade-in">
      <div className="editor-toolbar" role="toolbar" aria-label="Edit photo">
        <button type="button" onClick={() => turn("left")} aria-label="Rotate left">
          ⟲ <span>Rotate left</span>
        </button>
        <button type="button" onClick={() => turn("right")} aria-label="Rotate right">
          ⟳ <span>Rotate right</span>
        </button>
        <button type="button" onClick={() => setEdits(flip)} aria-label="Flip">
          ⇋ <span>Flip</span>
        </button>
      </div>

      {/* The photo and crop box are clipped (to darken outside the crop); the handles aren't, so the
          ones on the photo's edges can still be grabbed. */}
      {previewFailed && (
        <p className="error-message" role="alert">
          Couldn't show this photo for editing. Try a smaller photo.
        </p>
      )}
      <div className="crop-area">
        <div className="crop-clip">
          {preview && (
            <img
              ref={previewRef}
              className="uploaded-photo"
              alt="Photo being edited"
              src={preview}
              onLoad={(e) =>
                setShown({ width: e.currentTarget.width, height: e.currentTarget.height })
              }
            />
          )}
          {shown && <div ref={boxRef} className="crop-box" data-testid="crop-box" />}
        </div>
        {shown && (
          <Moveable
            ref={moveableRef}
            flushSync={flushSync}
            target={boxRef}
            draggable={true}
            resizable={true}
            keepRatio={shape === "square"}
            origin={false}
            snappable={true}
            // With position "css", right and bottom are distances from the container's edges.
            bounds={{ left: 0, top: 0, right: 0, bottom: 0, position: "css" }}
            onDrag={(e) => {
              e.target.style.transform = e.transform;
            }}
            onResize={(e) => {
              e.target.style.width = `${e.width}px`;
              e.target.style.height = `${e.height}px`;
              e.target.style.transform = e.drag.transform;
            }}
            onDragEnd={readCrop}
            onResizeEnd={readCrop}
          />
        )}
      </div>

      <fieldset className="crop-shape">
        <legend>Crop</legend>
        {(["free", "square"] as const).map((s) => (
          <label key={s} className="size-option">
            <input
              type="radio"
              name="crop-shape"
              value={s}
              checked={shape === s}
              onChange={() => chooseShape(s)}
            />
            <span className="size-name">{s === "free" ? "Free" : "Square"}</span>
          </label>
        ))}
      </fieldset>

      <div className="editor-actions">
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setShape("free");
            setEdits(NO_EDITS);
          }}
        >
          Reset
        </button>
        <button type="button" className="secondary-button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="create-gif-button" onClick={() => onApply(edits)}>
          ✓ Done
        </button>
      </div>
    </div>
  );
};

export default PhotoEditor;
