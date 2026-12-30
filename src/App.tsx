import "bootstrap/dist/css/bootstrap.min.css";
import "./App.css";
import CreateGifButton from "./components/CreateGifButton";
import Gif from "./components/Gif";
import gifshot from "gifshot";
import ImageUpload from "./components/ImageUpload";
import { useRef, useState } from "react";
import { defaultPlacement, placeOnEyes, type Placement } from "./placement";
import Sunglasses from "./components/Sunglasses";
import UploadedImage from "./components/UploadedImage";

type FaceStatus = "idle" | "looking" | "found" | "none" | "failed";

const FACE_STATUS_TEXT: Record<FaceStatus, string> = {
  idle: "Drag the sunglasses into place. Drag a corner to resize them.",
  looking: "Looking for a face…",
  found: "Found a face! Drag the sunglasses or a corner to adjust.",
  none: "Couldn't find a face. Drag the sunglasses into place.",
  failed: "Couldn't look for a face. Drag the sunglasses into place.",
};

function App() {
  const imageRef = useRef<HTMLImageElement>(null);
  const sunglassesRef = useRef<HTMLImageElement>(null);
  const [imageSrc, setimageSrc] = useState<string | null>(null);
  const [imageWidth, setImageWidth] = useState(0);
  const [gifSrc, setGifSrc] = useState<string | null>(null);
  const [showUploadedImage, setShowUploadedImage] = useState(false);
  const [showCreateGifButton, setShowCreateGifButton] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [isCreatingGif, setIsCreatingGif] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [faceStatus, setFaceStatus] = useState<FaceStatus>("idle");
  // Face detection can finish after the person has moved the sunglasses or picked another photo.
  // These let a late result know it should be ignored.
  const userMovedRef = useRef(false);
  const photoIdRef = useRef(0);

  const handleImageUpload = (file: File | undefined) => {
    const reader = new FileReader();
    const imageWidth = 128;

    reader.onloadend = () => {
      setimageSrc(reader.result as string);
      setImageWidth(imageWidth);
    };
    if (file) {
      reader.readAsDataURL(file);
    }
    photoIdRef.current++;
    userMovedRef.current = false;
    setPlacement(null);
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
    setPlacement(defaultPlacement(width, height));
    setFaceStatus("looking");

    import("./faceDetection")
      .then(({ findEyes }) => findEyes(image))
      .then((eyes) => {
        if (photoId !== photoIdRef.current) return;
        if (!eyes) return setFaceStatus("none");
        if (userMovedRef.current) return setFaceStatus("idle");
        setPlacement(placeOnEyes(eyes, width, height));
        setFaceStatus("found");
      })
      .catch((error: unknown) => {
        if (photoId !== photoIdRef.current) return;
        console.error("Face detection failed:", error);
        setFaceStatus("failed");
      });
  };

  const handleUserMove = () => {
    userMovedRef.current = true;
    if (faceStatus === "looking") setFaceStatus("idle");
  };

  const drawGifFrame = (
    image: HTMLImageElement,
    sunglasses: HTMLImageElement,
    sunglassesX: number,
    sunglassesY: number,
    sunglassesWidth: number,
    sunglassesHeight: number,
  ) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, image.width, image.height);
    ctx.drawImage(sunglasses, sunglassesX, sunglassesY, sunglassesWidth, sunglassesHeight);
    return canvas.toDataURL("image/png");
  };

  const handleGifCreation = () => {
    const image = imageRef.current;
    const sunglasses = sunglassesRef.current;
    if (!image || !sunglasses) return;
    setIsCreatingGif(true);
    const imageRect = image.getBoundingClientRect();
    const sunglassesRect = sunglasses.getBoundingClientRect();

    const images = [];

    // draw gif frame by frame
    for (let i = -sunglassesRect.height; i <= sunglassesRect.top - imageRect.top; i += 2) {
      images.push(
        drawGifFrame(
          image,
          sunglasses,
          sunglassesRect.left - imageRect.left,
          i,
          sunglassesRect.width,
          sunglassesRect.height,
        ),
      );
    }

    // add 10 more frames at the end
    for (let i = 0; i < 10; i++) {
      images.push(
        drawGifFrame(
          image,
          sunglasses,
          sunglassesRect.left - imageRect.left,
          sunglassesRect.top - imageRect.top,
          sunglassesRect.width,
          sunglassesRect.height,
        ),
      );
    }

    gifshot.createGIF(
      {
        images: images,
        gifWidth: image.width,
        gifHeight: image.height,
        numFrames: 5,
        numWorkers: 5,
        frameDuration: 0.01,
        sampleInterval: 10,
      },
      function (result) {
        setIsCreatingGif(false);
        if (result.error) {
          console.error("An error occurred: ", result.errorMsg);
          return;
        }
        setGifSrc(result.image);
        setShowUploadedImage(false);
        setShowCreateGifButton(false);
        setShowGif(true);
      },
    );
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
    setimageSrc(null);
    setGifSrc(null);
    setShowUploadedImage(false);
    setShowCreateGifButton(false);
    setShowGif(false);
    setIsCreatingGif(false);
    setPlacement(null);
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

        {showUploadedImage && (
          <div className="image-container fade-in">
            <div
              className="image-preview"
              style={{ position: "relative", width: "fit-content", margin: "0 auto" }}
            >
              <UploadedImage
                ref={imageRef}
                src={imageSrc ?? undefined}
                width={imageWidth}
                onLoad={handlePhotoLoad}
              />
              <Sunglasses ref={sunglassesRef} placement={placement} onUserMove={handleUserMove} />
            </div>
            <p className="face-status" role="status">
              {FACE_STATUS_TEXT[faceStatus]}
            </p>
          </div>
        )}

        {showCreateGifButton && (
          <CreateGifButton
            onClick={handleGifCreation}
            disabled={isCreatingGif}
            isLoading={isCreatingGif}
          />
        )}

        {isCreatingGif && <div className="loading-spinner"></div>}

        {showGif && (
          <div className="gif-result-card">
            <Gif src={gifSrc ?? undefined} />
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
