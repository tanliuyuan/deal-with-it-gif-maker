// Finds the eyes in a photo with MediaPipe's face detector. Everything runs in the browser: the
// engine (WebAssembly) and the model are served from this site, and the photo never leaves the
// page. App.tsx imports this module lazily, so the ~3 MB engine only loads once a photo is chosen.
import { FaceDetector, type Detection } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import modelAssetPath from "./assets/blaze_face_short_range.tflite?url";
import { MAX_FACES, type Eyes } from "./placement";

let detector: Promise<FaceDetector> | undefined;

function getDetector(): Promise<FaceDetector> {
  detector ??= FaceDetector.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath, delegate: "CPU" }, runningMode: "IMAGE" },
  ).catch((error: unknown) => {
    detector = undefined; // let the next photo try again
    throw error;
  });
  return detector;
}

const area = (d: Detection) => (d.boundingBox ? d.boundingBox.width * d.boundingBox.height : 0);

/**
 * Returns the eyes of the largest faces in the photo (up to `MAX_FACES`), left to right, as
 * fractions of the photo's width and height (0 to 1). Empty if there's no face.
 */
export async function findFaces(image: HTMLImageElement): Promise<Eyes[]> {
  const faceDetector = await getDetector();
  // Detect on the full-size photo, not the small preview the page shows.
  const bitmap = await createImageBitmap(image);
  try {
    return faceDetector
      .detect(bitmap)
      .detections.filter((d) => d.keypoints.length >= 2)
      .sort((a, b) => area(b) - area(a))
      .slice(0, MAX_FACES)
      .map((face): Eyes => {
        // The first two keypoints are the eyes. Sort them so "left" is the one on the left.
        const [a, b] = face.keypoints;
        return a.x <= b.x ? { left: a, right: b } : { left: b, right: a };
      })
      .sort((a, b) => a.left.x - b.left.x);
  } finally {
    bitmap.close();
  }
}
