import "bootstrap/dist/css/bootstrap.min.css";
import "./App.css";
import CreateGifButton from "./components/CreateGifButton";
import Gif from "./components/Gif";
import ImageUpload from "./components/ImageUpload";
import { useRef, useState } from "react";
import {
  closestAvailable,
  DEFAULT_GIF_SIZE,
  gifSize as sizeFor,
  type GifSizeId,
  type Size,
} from "./gifSize";
import { makeGif, type Gif as GifFile } from "./makeGif";
import { useOnResize } from "./useOnResize";
import { isUnedited, NO_EDITS, renderEdited, samePhoto, type Edits } from "./photoEdits";
import {
  defaultPlacement,
  heightFor,
  MAX_FACES,
  measure,
  placeOnEyes,
  type Placement,
} from "./placement";
import PhotoEditor from "./components/PhotoEditor";
import SizePicker from "./components/SizePicker";
import Sunglasses from "./components/Sunglasses";
import UploadedImage from "./components/UploadedImage";

type FaceStatus = "idle" | "looking" | "found" | "none" | "failed";

/** One pair of sunglasses on the photo. `id` keeps each pair's element as others come and go. */
type Pair = { id: number; placement: Placement };

const FACE_STATUS_TEXT: Record<FaceStatus, string> = {
  idle: "Drag the sunglasses into place. Use the handles or pinch to resize and turn them.",
  looking: "Looking for a face…",
  found: "Found a face! Drag to move. Use the handles or pinch to resize and turn.",
  none: "Couldn't find a face. Drag the sunglasses into place.",
  failed: "Couldn't look for a face. Drag the sunglasses into place.",
};

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function App() {
  const imageRef = useRef<HTMLImageElement>(null);
  // Each pair's element, by id. GIF making and resizing read where the person put them from these.
  const sunglassesRefs = useRef(new Map<number, HTMLImageElement>());
  const nextPairIdRef = useRef(0);
  const previewRef = useRef<HTMLDivElement>(null);
  const [imageSrc, setimageSrc] = useState<string | null>(null);
  const [photoSize, setPhotoSize] = useState<Size | null>(null);
  // The photo as picked, the edits applied to it, and the original loaded for the editor to draw.
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [edits, setEdits] = useState<Edits>(NO_EDITS);
  const [editing, setEditing] = useState<HTMLImageElement | null>(null);
  const editedUrlRef = useRef<string | null>(null);
  // Set while the editor is opening, and from Done until the edited photo is on screen. The old
  // photo is still showing then, so making a GIF or editing again would use the wrong photo.
  const [busy, setBusy] = useState<"opening" | "applying" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The size the person picked. A photo too small for it gets the next smaller size, but the pick
  // is kept, so it comes back for the next, bigger photo.
  const [gifSizeId, setGifSizeId] = useState<GifSizeId>(DEFAULT_GIF_SIZE);
  const [gifSize, setGifSize] = useState<Size | null>(null);
  const [gif, setGif] = useState<GifFile | null>(null);
  const gifSrc = gif?.url ?? null;
  const [showUploadedImage, setShowUploadedImage] = useState(false);
  const [showCreateGifButton, setShowCreateGifButton] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [isCreatingGif, setIsCreatingGif] = useState(false);
  const [pairs, setPairsState] = useState<Pair[]>([]);
  const setPairs = (placements: Placement[]) =>
    setPairsState(placements.map((placement) => ({ id: nextPairIdRef.current++, placement })));
  const [facesFound, setFacesFound] = useState(0);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>("idle");
  // Face detection can finish after the person has moved the sunglasses or picked another photo.
  // These let a late result know it should be ignored.
  const userMovedRef = useRef(false);
  const photoIdRef = useRef(0);
  // The photo's size on screen the last time it was measured.
  const shownSizeRef = useRef<Size | null>(null);

  // The sunglasses are placed in screen pixels. When the photo changes size on screen (the window
  // is resized, a phone is turned), scale them with it so they stay on the same spot of the photo.
  useOnResize(imageRef, showUploadedImage, (size) => {
    const last = shownSizeRef.current;
    shownSizeRef.current = size;
    const image = imageRef.current;
    if (!last || last.width === size.width || pairs.length === 0 || !image) return;
    const scale = size.width / last.width;
    const photoBox = image.getBoundingClientRect();
    setPairsState(
      pairs.map((pair) => {
        const el = sunglassesRefs.current.get(pair.id);
        if (!el) return pair;
        const now = measure(el, photoBox);
        const placement = { ...now, x: now.x * scale, y: now.y * scale, width: now.width * scale };
        return { ...pair, placement };
      }),
    );
  });
  // The size the GIF is made at: the pick, or the next smaller one if the photo is too small for it.
  const sizeId = photoSize && closestAvailable(photoSize, gifSizeId);

  const handleImageUpload = (file: File | undefined) => {
    const reader = new FileReader();

    reader.onloadend = () => {
      setOriginalSrc(reader.result as string);
      setimageSrc(reader.result as string);
    };
    forgetEditedPhoto();
    setEdits(NO_EDITS);
    setEditing(null);
    setBusy(null);
    setError(null);
    if (file) {
      reader.readAsDataURL(file);
    }
    photoIdRef.current++;
    userMovedRef.current = false;
    setPhotoSize(null);
    setPairs([]);
    setFaceStatus("idle");
    setShowUploadedImage(true);
    setShowCreateGifButton(true);
    setShowGif(false);
  };

  // Once the photo is on the page, show the sunglasses in a default spot, then look for a face and
  // move them onto the eyes.
  const handlePhotoLoad = () => {
    const image = imageRef.current;
    if (!image) return;
    const { width, height } = image;
    const photoId = photoIdRef.current;
    shownSizeRef.current = { width, height };
    setBusy(null);
    const natural = { width: image.naturalWidth, height: image.naturalHeight };
    setPhotoSize(natural);
    setPairs([defaultPlacement(width, height)]);
    setFaceStatus("looking");

    import("./faceDetection")
      .then(({ findFaces }) => findFaces(image))
      .then((faces) => {
        if (photoId !== photoIdRef.current) return;
        if (faces.length === 0) return setFaceStatus("none");
        if (userMovedRef.current) return setFaceStatus("idle");
        // Measured now, in case the photo changed size on screen while the detector ran.
        setPairs(faces.map((eyes) => placeOnEyes(eyes, image.width, image.height)));
        setFacesFound(faces.length);
        setFaceStatus("found");
      })
      .catch((error: unknown) => {
        if (photoId !== photoIdRef.current) return;
        console.error("Face detection failed:", error);
        setFaceStatus("failed");
      });
  };

  // A photo the browser can't show (HEIC on most browsers, a damaged file, or an edited photo that
  // failed to decode) never fires onLoad. Go back to picking a photo and say why.
  const handlePhotoError = () => {
    if (!imageSrc) return;
    resetApp();
    setError("Couldn't open this photo. Try a JPG or PNG.");
  };

  const forgetEditedPhoto = () => {
    if (editedUrlRef.current) URL.revokeObjectURL(editedUrlRef.current);
    editedUrlRef.current = null;
  };

  const startEditing = () => {
    if (!originalSrc) return;
    const original = new Image();
    original.src = originalSrc;
    setBusy("opening");
    setError(null);
    original
      .decode()
      .then(() => setEditing(original))
      .catch((error: unknown) => {
        console.error("Couldn't open the photo for editing:", error);
        setError("Couldn't open the photo for editing.");
      })
      .finally(() => setBusy(null));
  };

  // Show the edited photo. Loading it runs face detection again, since the face may have moved.
  const applyEdits = (next: Edits) => {
    const original = editing;
    setEditing(null);
    if (!original || !originalSrc) return;
    // Only the crop shape setting changed: the photo stays as it is.
    if (samePhoto(next, edits)) return setEdits(next);
    const showPhoto = (src: string) => {
      photoIdRef.current++;
      userMovedRef.current = false;
      setPairs([]);
      setPhotoSize(null);
      setEdits(next);
      setimageSrc(src);
    };
    // Busy until the new photo loads (handlePhotoLoad clears it).
    setBusy("applying");
    setError(null);
    if (isUnedited(next)) {
      forgetEditedPhoto();
      return showPhoto(originalSrc);
    }
    renderEdited(original, next)
      .then((url) => {
        forgetEditedPhoto();
        editedUrlRef.current = url;
        showPhoto(url);
      })
      .catch((error: unknown) => {
        console.error("Couldn't edit the photo:", error);
        setBusy(null);
        setError("Couldn't apply your edits. Try a smaller photo.");
      });
  };

  const handleUserMove = () => {
    userMovedRef.current = true;
    if (faceStatus === "looking") setFaceStatus("idle");
  };

  // Another pair, for a face the detector missed: the size of the first pair, in the middle.
  const addPair = () => {
    const image = imageRef.current;
    if (!image || pairs.length >= MAX_FACES) return;
    handleUserMove();
    const first = sunglassesRefs.current.get(pairs[0]?.id);
    const start = defaultPlacement(image.width, image.height);
    const width = first ? measure(first, image.getBoundingClientRect()).width : start.width;
    const placement = {
      x: (image.width - width) / 2,
      y: image.height / 2 - heightFor(width) / 2,
      width,
      angle: 0,
    };
    setPairsState([...pairs, { id: nextPairIdRef.current++, placement }]);
  };

  const removePair = (id: number) => {
    handleUserMove();
    setPairsState(pairs.filter((pair) => pair.id !== id));
  };

  const handleGifCreation = () => {
    const image = imageRef.current;
    const elements = pairs.flatMap((pair) => sunglassesRefs.current.get(pair.id) ?? []);
    if (!image || elements.length === 0 || !photoSize || !sizeId || busy) return;
    const imageRect = image.getBoundingClientRect();
    const boxes = elements.map((el) => {
      const where = measure(el, imageRect);
      return { ...where, height: heightFor(where.width) };
    });
    const output = sizeFor(photoSize, sizeId);
    setIsCreatingGif(true);
    setError(null);

    makeGif(image, elements[0], boxes, imageRect.width, output)
      .then((made) => {
        setGif(made);
        setGifSize(output);
        setShowUploadedImage(false);
        setShowCreateGifButton(false);
        setShowGif(true);
      })
      .catch((error: unknown) => {
        console.error("Couldn't make the GIF:", error);
        setError("Couldn't make the GIF. Try a smaller size.");
      })
      .finally(() => setIsCreatingGif(false));
  };

  const handleDownload = () => {
    const link = document.createElement("a");
    if (!gifSrc) return;
    link.href = gifSrc;
    link.download = "deal-with-it.gif";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetApp = () => {
    if (gif) URL.revokeObjectURL(gif.url);
    setimageSrc(null);
    setGif(null);
    setGifSize(null);
    setPhotoSize(null);
    setOriginalSrc(null);
    setEdits(NO_EDITS);
    setEditing(null);
    setBusy(null);
    setError(null);
    forgetEditedPhoto();
    setShowUploadedImage(false);
    setShowCreateGifButton(false);
    setShowGif(false);
    setIsCreatingGif(false);
    setPairs([]);
    setFaceStatus("idle");
    photoIdRef.current++;
  };

  return (
    <div className="App">
      <div className="app-header">
        <h1 className="app-title">Deal With It</h1>
        <p className="app-subtitle">Create awesome "deal with it" GIFs with sunglasses</p>
      </div>

      <div className="main-container">
        {!showUploadedImage && !showGif && <ImageUpload onUpload={handleImageUpload} />}

        {showUploadedImage && editing && (
          <PhotoEditor
            photo={editing}
            edits={edits}
            onApply={applyEdits}
            onCancel={() => setEditing(null)}
          />
        )}

        {/* Hidden, not removed, while editing, so Cancel keeps the sunglasses where they were. */}
        {showUploadedImage && (
          <div className="image-container fade-in" hidden={!!editing}>
            <div
              ref={previewRef}
              className="image-preview"
              style={{ position: "relative", width: "fit-content", margin: "0 auto" }}
            >
              <UploadedImage
                ref={imageRef}
                src={imageSrc ?? undefined}
                onLoad={handlePhotoLoad}
                onError={handlePhotoError}
              />
              {pairs.map(({ id, placement }) => (
                <Sunglasses
                  key={id}
                  ref={(el) => {
                    if (el) sunglassesRefs.current.set(id, el);
                    else sunglassesRefs.current.delete(id);
                  }}
                  placement={placement}
                  onUserMove={handleUserMove}
                  pinchArea={previewRef}
                  onRemove={pairs.length > 1 ? () => removePair(id) : undefined}
                />
              ))}
            </div>
            <p className="face-status" role="status">
              {busy === "applying"
                ? "Applying your edits…"
                : busy === "opening"
                  ? "Opening the editor…"
                  : faceStatus === "found" && facesFound > 1
                    ? `Found ${facesFound} faces! ${FACE_STATUS_TEXT.found.replace(/^Found a face! /, "")}`
                    : FACE_STATUS_TEXT[faceStatus]}
            </p>
            <div className="photo-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={addPair}
                disabled={isCreatingGif || !photoSize || !!busy || pairs.length >= MAX_FACES}
              >
                🕶️ Add sunglasses
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={startEditing}
                disabled={isCreatingGif || !photoSize || !!busy}
              >
                ✂️ Rotate, flip or crop
              </button>
            </div>
          </div>
        )}

        {showCreateGifButton && photoSize && sizeId && !editing && (
          <SizePicker
            photo={photoSize}
            value={sizeId}
            onChange={setGifSizeId}
            disabled={isCreatingGif || !!busy}
          />
        )}

        {showCreateGifButton && !editing && (
          <CreateGifButton
            onClick={handleGifCreation}
            disabled={isCreatingGif || !!busy}
            isLoading={isCreatingGif}
          />
        )}

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        {isCreatingGif && <div className="loading-spinner"></div>}

        {showGif && (
          <div className="gif-result-card">
            <Gif src={gifSrc ?? undefined} />
            {gif && gifSize && (
              <p className="gif-details">
                {gifSize.width}×{gifSize.height} · {formatBytes(gif.bytes)}
              </p>
            )}
            <div
              style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}
            >
              <button className="download-button" onClick={handleDownload}>
                ⬇ Download GIF
              </button>
              <button className="create-gif-button" onClick={resetApp}>
                🔄 Create Another
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
