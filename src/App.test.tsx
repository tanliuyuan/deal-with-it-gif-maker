import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import gifshot from "gifshot";
import App from "./App";
import { findEyes } from "./faceDetection";
import { placeOnEyes } from "./placement";

// jsdom has no canvas or layout engine, and react-moveable needs both.
vi.mock("react-moveable", () => ({ default: () => null }));
vi.mock("gifshot", () => ({ default: { createGIF: vi.fn() } }));
// The real detector needs WebAssembly and a canvas; check it in a real browser (see AGENTS.md).
vi.mock("./faceDetection", () => ({ findEyes: vi.fn() }));

const createGIF = vi.mocked(gifshot.createGIF);
const mockFindEyes = vi.mocked(findEyes);
const EYES = { left: { x: 0.3, y: 0.4 }, right: { x: 0.7, y: 0.4 } };
const photo = () => new File(["fake"], "face.png", { type: "image/png" });

beforeEach(() => {
  createGIF.mockReset();
  mockFindEyes.mockReset().mockResolvedValue(null);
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

// jsdom never loads images, so fire the load event the app waits for.
async function loadPhoto() {
  const image = await waitFor(() => {
    const img = screen.getByAltText("UploadedImage");
    expect(img).toHaveAttribute("src");
    return img as HTMLImageElement;
  });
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
  mockFindEyes.mockResolvedValue(EYES);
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

test("says so when there's no face", async () => {
  await uploadPhoto();
  expect(await screen.findByText(/couldn't find a face/i)).toBeInTheDocument();
  expect(screen.getByAltText("Sunglasses")).toBeVisible();
});

test("still works when face detection fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockFindEyes.mockRejectedValue(new Error("no WebAssembly"));
  await uploadPhoto();

  expect(await screen.findByText(/couldn't look for a face/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

test("ignores a face found for a photo that's been replaced", async () => {
  let finishFirst: (eyes: typeof EYES) => void = () => {};
  mockFindEyes.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
  const user = await uploadPhoto();
  createGIF.mockImplementation((_options, done) => done({ error: false, image: "data:," }));
  await user.click(screen.getByRole("button", { name: /deal with it/i }));
  await user.click(screen.getByRole("button", { name: /create another/i }));
  await user.upload(screen.getByLabelText(/choose your photo/i), photo());
  await loadPhoto();
  expect(await screen.findByText(/couldn't find a face/i)).toBeInTheDocument();

  finishFirst(EYES);

  await new Promise((r) => setTimeout(r, 0));
  expect(screen.getByText(/couldn't find a face/i)).toBeInTheDocument();
});

test("makes a GIF with the sunglasses sliding down and shows it", async () => {
  const user = await uploadPhoto();
  createGIF.mockImplementation((_options, done) =>
    done({ error: false, image: "data:image/gif;base64,R0lGOD" }),
  );

  await user.click(screen.getByRole("button", { name: /deal with it/i }));

  const options = createGIF.mock.calls[0][0];
  // Sliding frames plus the 10 frames held at the end.
  expect(options.images.length).toBeGreaterThan(10);
  expect(screen.getByAltText("deal-with-it")).toHaveAttribute(
    "src",
    "data:image/gif;base64,R0lGOD",
  );
  expect(screen.getByRole("button", { name: /download gif/i })).toBeInTheDocument();
});

test("a failed GIF keeps the editor open", async () => {
  const user = await uploadPhoto();
  vi.spyOn(console, "error").mockImplementation(() => {});
  createGIF.mockImplementation((_options, done) =>
    done({ error: true, errorMsg: "boom", image: "" }),
  );

  await user.click(screen.getByRole("button", { name: /deal with it/i }));

  expect(screen.queryByAltText("deal-with-it")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /deal with it/i })).toBeEnabled();
});

test("Create Another goes back to the upload screen", async () => {
  const user = await uploadPhoto();
  createGIF.mockImplementation((_options, done) => done({ error: false, image: "data:," }));
  await user.click(screen.getByRole("button", { name: /deal with it/i }));

  await user.click(screen.getByRole("button", { name: /create another/i }));

  expect(screen.getByLabelText(/choose your photo/i)).toBeInTheDocument();
});
