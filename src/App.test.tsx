import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { findFaces } from "./faceDetection";
import { makeGif } from "./makeGif";
import { renderEdited } from "./photoEdits";
import { heightFor, placeOnEyes } from "./placement";
import { resizeAll } from "./test/resizeObserver";

// jsdom has no canvas or layout engine, and react-moveable needs both.
vi.mock("react-moveable", () => ({ default: () => null, makeAble: (name: string) => ({ name }) }));
// The real GIF is made in a Web Worker, which jsdom doesn't have; encodeGif.test.ts tests the encoder.
vi.mock("./makeGif", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./makeGif")>()),
  makeGif: vi.fn(),
}));
// The real detector needs WebAssembly and a canvas; check it in a real browser (see AGENTS.md).
vi.mock("./faceDetection", () => ({ findFaces: vi.fn() }));
// Drawing the edited photo needs a real canvas; the edit math itself is tested in photoEdits.test.ts.
vi.mock("./photoEdits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./photoEdits")>()),
  renderPreview: () => Promise.resolve("blob:preview"),
  renderEdited: vi.fn(),
}));

const mockMakeGif = vi.mocked(makeGif);
/** The GIF size makeGif was asked for. */
const outputSize = (call = 0) => mockMakeGif.mock.calls[call][4];
const mockFindFaces = vi.mocked(findFaces);
const mockRenderEdited = vi.mocked(renderEdited);
const EYES = { left: { x: 0.3, y: 0.4 }, right: { x: 0.7, y: 0.4 } };
const photo = () => new File(["fake"], "face.png", { type: "image/png" });

beforeEach(() => {
  mockMakeGif.mockReset().mockResolvedValue({ url: "blob:gif", bytes: 1024 });
  mockFindFaces.mockReset().mockResolvedValue([]);
  mockRenderEdited.mockReset().mockResolvedValue("blob:edited");
  // jsdom can't decode images or make object URLs.
  HTMLImageElement.prototype.decode = () => Promise.resolve();
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
  // jsdom doesn't decode images, so give every photo a real-looking size.
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1000);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(800);
  // …and the size it's shown at in the editor.
  vi.spyOn(HTMLImageElement.prototype, "width", "get").mockReturnValue(480);
  vi.spyOn(HTMLImageElement.prototype, "height", "get").mockReturnValue(384);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,");
});

async function uploadPhoto() {
  const user = userEvent.setup();
  render(<App />);
  await user.upload(screen.getByLabelText(/choose your photo/i), photo());
  await loadPhoto();
  return user;
}

// The photo once it has a src (optionally a given one). jsdom never loads images, so tests fire
// the load or error event the app waits for themselves.
const findPhoto = (src?: string) =>
  waitFor(() => {
    const img = screen.getByAltText("UploadedImage");
    if (src) expect(img).toHaveAttribute("src", src);
    else expect(img).toHaveAttribute("src");
    return img as HTMLImageElement;
  });

async function loadPhoto() {
  const image = await findPhoto();
  fireEvent.load(image);
  return image;
}

test("starts on the upload screen", () => {
  render(<App />);
  expect(screen.getByLabelText(/choose your photo/i)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /deal with it/i })).not.toBeInTheDocument();
});

test("uploading a photo shows it with the sunglasses", async () => {
  await uploadPhoto();
  expect(screen.getByAltText("Sunglasses")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

test("dropping a photo works like choosing one", async () => {
  const { container } = render(<App />);
  fireEvent.drop(container.querySelector(".upload-card")!, {
    dataTransfer: { files: [photo()] },
  });
  await loadPhoto();
});

test("puts the sunglasses on the face it finds", async () => {
  mockFindFaces.mockResolvedValue([EYES]);
  await uploadPhoto();

  expect(await screen.findByText(/found a face/i)).toBeInTheDocument();
  const image = screen.getByAltText("UploadedImage") as HTMLImageElement;
  const expected = placeOnEyes(EYES, image.width, image.height);
  const sunglasses = screen.getByAltText("Sunglasses");
  expect(parseFloat(sunglasses.style.width)).toBeCloseTo(expected.width, 2);
  const [x, y] = sunglasses.style.transform.match(/-?[\d.]+/g)!.map(Number);
  expect(x).toBeCloseTo(expected.x, 2);
  expect(y).toBeCloseTo(expected.y, 2);
});

// Makes the photo (and the editor's preview) show at a new size, as a window resize would.
function showPhotoAt(width: number, height: number) {
  vi.spyOn(HTMLImageElement.prototype, "width", "get").mockReturnValue(width);
  vi.spyOn(HTMLImageElement.prototype, "height", "get").mockReturnValue(height);
  act(() => resizeAll());
}

const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height }) as DOMRect;

test("the sunglasses stay on the same spot when the photo changes size on screen", async () => {
  await uploadPhoto(); // shown at 480×384
  const sunglasses = screen.getByAltText("Sunglasses");
  // Where they are on screen: 120px right of and 60px below the photo's corner, 200px wide.
  vi.spyOn(screen.getByAltText("UploadedImage"), "getBoundingClientRect").mockReturnValue(
    box(10, 20, 240, 192),
  );
  vi.spyOn(sunglasses, "getBoundingClientRect").mockReturnValue(box(130, 80, 200, heightFor(200)));

  showPhotoAt(240, 192); // half the size

  expect(parseFloat(sunglasses.style.width)).toBeCloseTo(100);
  const [x, y] = sunglasses.style.transform.match(/-?[\d.]+/g)!.map(Number);
  expect(x).toBeCloseTo(60);
  expect(y).toBeCloseTo(30);
});

test("says so when there's no face", async () => {
  await uploadPhoto();
  expect(await screen.findByText(/couldn't find a face/i)).toBeInTheDocument();
  expect(screen.getByAltText("Sunglasses")).toBeVisible();
});

test("still works when face detection fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockFindFaces.mockRejectedValue(new Error("no WebAssembly"));
  await uploadPhoto();

  expect(await screen.findByText(/couldn't look for a face/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

test("ignores a face found for a photo that's been replaced", async () => {
  let finishFirst: (faces: (typeof EYES)[]) => void = () => {};
  mockFindFaces.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
  const user = await uploadPhoto();
  await makeTheGif(user);
  await user.click(screen.getByRole("button", { name: /create another/i }));
  await user.upload(screen.getByLabelText(/choose your photo/i), photo());
  await loadPhoto();
  expect(await screen.findByText(/couldn't find a face/i)).toBeInTheDocument();

  finishFirst([EYES]);

  await new Promise((r) => setTimeout(r, 0));
  expect(screen.getByText(/couldn't find a face/i)).toBeInTheDocument();
});

test("makes a GIF with the sunglasses sliding down and shows it", async () => {
  const user = await uploadPhoto();

  await makeTheGif(user);

  expect(outputSize()).toEqual({ width: 480, height: 384 }); // the default Medium size
  expect(screen.getByAltText("deal-with-it")).toHaveAttribute("src", "blob:gif");
  expect(screen.getByRole("button", { name: /download gif/i })).toBeInTheDocument();
});

test("a failed GIF keeps the editor open", async () => {
  const user = await uploadPhoto();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockMakeGif.mockRejectedValue(new Error("boom"));

  await makeTheGif(user);

  expect(screen.queryByAltText("deal-with-it")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(/couldn't make the gif/i);
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

test("Create Another goes back to the upload screen", async () => {
  const user = await uploadPhoto();
  await makeTheGif(user);

  await user.click(screen.getByRole("button", { name: /create another/i }));

  expect(screen.getByLabelText(/choose your photo/i)).toBeInTheDocument();
});

test("offers GIF sizes, with the photo's own size as Original", async () => {
  await uploadPhoto();
  expect(screen.getByRole("radio", { name: /medium/i })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Emoji, 128×102" })).toBeEnabled();
  expect(screen.getByRole("radio", { name: "Original, 1000×800" })).toBeEnabled();
});

test("makes the GIF at the size picked", async () => {
  const user = await uploadPhoto();

  await user.click(screen.getByRole("radio", { name: /emoji/i }));
  await makeTheGif(user);

  expect(outputSize()).toEqual({ width: 128, height: 102 });
  expect(screen.getByText(/128×102 · 1 KB/)).toBeInTheDocument();
});

test("sizes bigger than the photo can't be picked", async () => {
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(300);
  await uploadPhoto();

  expect(screen.getByRole("radio", { name: /large/i })).toBeDisabled();
  expect(screen.getByRole("radio", { name: /medium/i })).toBeDisabled();
  // Medium was the default, so the pick falls back to the next size that fits.
  expect(screen.getByRole("radio", { name: /small/i })).toBeChecked();
});

test("keeps the size picked for when a later photo is big enough again", async () => {
  const user = await uploadPhoto(); // 1000×800
  await user.click(screen.getByRole("radio", { name: /large/i }));

  // A crop makes the photo too small for Large, so the next smaller size is used...
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(300);
  await openEditor(user);
  await user.click(screen.getByRole("button", { name: "Rotate right" }));
  await user.click(screen.getByRole("button", { name: /done/i }));
  await loadEditedPhoto();
  expect(screen.getByRole("radio", { name: /small/i })).toBeChecked();

  // ...and Large comes back once the photo is big enough for it.
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1000);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(800);
  mockRenderEdited.mockResolvedValue("blob:edited-again");
  await openEditor(user);
  await user.click(screen.getByRole("button", { name: "Rotate right" }));
  await user.click(screen.getByRole("button", { name: /done/i }));
  await loadEditedPhoto("blob:edited-again");
  expect(await screen.findByRole("radio", { name: /large/i })).toBeChecked();
});

test("a photo the browser can't open goes back to picking one, and says why", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.upload(
    screen.getByLabelText(/choose your photo/i),
    new File(["fake"], "photo.heic", { type: "image/heic" }),
  );
  fireEvent.error(await findPhoto());

  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't open this photo/i);
  expect(screen.getByLabelText(/choose your photo/i)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /deal with it/i })).not.toBeInTheDocument();
});

// GIF frames are drawn with pauses in between, so wait until the GIF is actually made.
async function makeTheGif(user: ReturnType<typeof userEvent.setup>) {
  const calls = mockMakeGif.mock.calls.length;
  await user.click(screen.getByRole("button", { name: /deal with it/i }));
  await waitFor(() => expect(mockMakeGif.mock.calls.length).toBeGreaterThan(calls));
}

async function openEditor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /rotate, flip or crop/i }));
  fireEvent.load(await screen.findByAltText("Photo being edited"));
}

test("rotating the photo shows the edited photo and looks for the face again", async () => {
  const user = await uploadPhoto();
  await openEditor(user);
  expect(screen.queryByRole("button", { name: /deal with it/i })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Rotate right" }));
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(mockRenderEdited.mock.calls[0][1]).toMatchObject({ rotation: 90, flipped: false });
  await loadEditedPhoto();
  await waitFor(() => expect(mockFindFaces).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeInTheDocument();
});

test("Cancel leaves the photo and the sunglasses as they were", async () => {
  mockFindFaces.mockResolvedValue([EYES]);
  const user = await uploadPhoto();
  await screen.findByText(/found a face/i);
  const before = screen.getByAltText("Sunglasses").style.transform;
  await openEditor(user);

  await user.click(screen.getByRole("button", { name: "Flip" }));
  await user.click(screen.getByRole("button", { name: /cancel/i }));

  expect(mockRenderEdited).not.toHaveBeenCalled();
  expect(screen.getByAltText("UploadedImage").getAttribute("src")).toMatch(/^data:/);
  expect(screen.getByAltText("Sunglasses").style.transform).toBe(before);
  expect(mockFindFaces).toHaveBeenCalledTimes(1);
});

test("a square crop is the biggest centered square", async () => {
  const user = await uploadPhoto(); // 1000×800
  await openEditor(user);

  await user.click(screen.getByRole("radio", { name: /square/i }));
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(mockRenderEdited.mock.calls[0][1].crop).toEqual({ x: 0.1, y: 0, width: 0.8, height: 1 });
});

test("reopening the editor on a square crop keeps it square", async () => {
  const user = await uploadPhoto();
  await openEditor(user);
  await user.click(screen.getByRole("radio", { name: /square/i }));
  await user.click(screen.getByRole("button", { name: /done/i }));
  await loadEditedPhoto();

  await openEditor(user);
  expect(screen.getByRole("radio", { name: /square/i })).toBeChecked();
});

test("Square on an already square photo is remembered without redrawing the photo", async () => {
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(1000);
  const user = await uploadPhoto(); // 1000×1000
  await openEditor(user);
  await user.click(screen.getByRole("radio", { name: /square/i }));
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(mockRenderEdited).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
  await openEditor(user);
  expect(screen.getByRole("radio", { name: /square/i })).toBeChecked();
});

test("the crop box follows the photo when it changes size on screen", async () => {
  const user = await uploadPhoto(); // 1000×800, shown at 480×384
  await openEditor(user);
  await user.click(screen.getByRole("radio", { name: /square/i }));
  const cropBox = screen.getByTestId("crop-box");
  expect(cropBox.style.left).toBe("48px"); // 10% in

  showPhotoAt(240, 192);
  expect(cropBox.style.left).toBe("24px");
  expect(cropBox.style.width).toBe("192px");
});

test("Done without changes keeps the original photo", async () => {
  const user = await uploadPhoto();
  await openEditor(user);
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(mockRenderEdited).not.toHaveBeenCalled();
  expect(screen.getByAltText("UploadedImage").getAttribute("src")).toMatch(/^data:/);
});

test("while edits are being applied, nothing can use the old photo", async () => {
  let finish: (url: string) => void = () => {};
  mockRenderEdited.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const user = await uploadPhoto();
  await openEditor(user);
  await user.click(screen.getByRole("button", { name: "Rotate right" }));
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(screen.getByText(/applying your edits/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeDisabled();
  expect(screen.getByRole("button", { name: /rotate, flip or crop/i })).toBeDisabled();
  expect(screen.getByRole("radio", { name: /medium/i })).toBeDisabled();

  finish("blob:edited");
  await loadEditedPhoto();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
  expect(screen.getByRole("button", { name: /rotate, flip or crop/i })).toBeEnabled();
});

test("says so when edits can't be applied", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockRenderEdited.mockRejectedValue(new Error("canvas too big"));
  const user = await uploadPhoto();
  await openEditor(user);
  await user.click(screen.getByRole("button", { name: "Flip" }));
  await user.click(screen.getByRole("button", { name: /done/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't apply your edits/i);
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

async function loadEditedPhoto(src = "blob:edited") {
  fireEvent.load(await findPhoto(src));
}

const SECOND_FACE = { left: { x: 0.1, y: 0.6 }, right: { x: 0.25, y: 0.6 } };

test("puts sunglasses on every face it finds", async () => {
  mockFindFaces.mockResolvedValue([EYES, SECOND_FACE]);
  const user = await uploadPhoto();

  expect(await screen.findByText(/found 2 faces/i)).toBeInTheDocument();
  expect(screen.getAllByAltText("Sunglasses")).toHaveLength(2);

  await makeTheGif(user);
  expect(mockMakeGif.mock.calls[0][2]).toHaveLength(2); // a box for each pair
});

test("adds sunglasses for a face it missed, up to three pairs", async () => {
  const user = await uploadPhoto();
  await screen.findByText(/couldn't find a face/i);
  const add = screen.getByRole("button", { name: /add sunglasses/i });

  await user.click(add);
  expect(screen.getAllByAltText("Sunglasses")).toHaveLength(2);
  await user.click(add);
  expect(screen.getAllByAltText("Sunglasses")).toHaveLength(3);
  expect(add).toBeDisabled();

  await makeTheGif(user);
  expect(mockMakeGif.mock.calls[0][2]).toHaveLength(3);
});

test("added sunglasses aren't replaced by a face found afterwards", async () => {
  let finish: (faces: (typeof EYES)[]) => void = () => {};
  mockFindFaces.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const user = await uploadPhoto();
  await user.click(screen.getByRole("button", { name: /add sunglasses/i }));

  finish([EYES]);

  await new Promise((r) => setTimeout(r, 0));
  expect(screen.getAllByAltText("Sunglasses")).toHaveLength(2);
});
