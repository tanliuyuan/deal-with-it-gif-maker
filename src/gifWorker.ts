// Makes the GIF off the main thread, so the page stays responsive while it encodes.
import { encodeGif, type GifJob } from "./encodeGif";

export type GifWorkerReply = { ok: true; bytes: Uint8Array } | { ok: false; message: string };

const worker = self as unknown as Worker;

worker.addEventListener("message", (event: MessageEvent<GifJob>) => {
  try {
    const bytes = encodeGif(event.data);
    worker.postMessage({ ok: true, bytes } satisfies GifWorkerReply, [bytes.buffer]);
  } catch (error) {
    worker.postMessage({ ok: false, message: String(error) } satisfies GifWorkerReply);
  }
});
