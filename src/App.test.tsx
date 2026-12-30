import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import gifshot from "gifshot";
import App from "./App";

// jsdom has no canvas or layout engine, and react-moveable needs both.
vi.mock("react-moveable", () => ({ default: () => null }));
vi.mock("gifshot", () => ({ default: { createGIF: vi.fn() } }));

const createGIF = vi.mocked(gifshot.createGIF);
const photo = () => new File(["fake"], "face.png", { type: "image/png" });

beforeEach(() => {
  createGIF.mockReset();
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
  await waitFor(() => expect(screen.getByAltText("UploadedImage")).toHaveAttribute("src"));
  return user;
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
  await waitFor(() => expect(screen.getByAltText("UploadedImage")).toHaveAttribute("src"));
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
