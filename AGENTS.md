# Notes for AI agents

Read `README.md` first for what the app does and how to run it.

## Verifying a change

- `npm run check` is the one command that says a change is done: type check, lint, Prettier, tests,
  then a production build. Run it before you call anything finished, and fix what it reports rather
  than loosening a rule.
- Use Node 24 (`nvm use` reads `.nvmrc`). The tools need 22.22.2+, 24.15+ or 26+; `engines` in
  `package.json` says the same.
- Tests are in `src/*.test.ts(x)` (Vitest + Testing Library + jsdom). jsdom has no canvas, layout or
  WebAssembly, so the app tests mock `gifshot`, `react-moveable`, the canvas and `src/faceDetection.ts`.
  They check the flow, not the pixels. `src/placement.test.ts` checks the placement math for real.
- Because of that, anything that touches GIF making, positioning or dragging needs a real browser:
  `npm run build && npm run preview`, then upload a photo, click **Deal With It!**, and check the GIF
  and the console. Screenshot the result if you can. For face detection, use a real photo of a face
  and also one without a face. MediaPipe logs `INFO: Created TensorFlow Lite XNNPACK delegate for CPU`
  through `console.error`; that one is harmless.
- `npm run format` fixes formatting; don't hand-format.

## How it works

- Everything happens in the browser, and the README promises that the photo never leaves it. Keep
  that promise:
  - Never send the photo, the frames or the GIF anywhere (no `fetch`, upload, analytics or error
    reporting that could include them).
  - Don't add requests to other sites (CDNs, Google Fonts, analytics). The README says everything
    comes from the app's own site; if that ever has to change, update the README's
    "Your photo stays on your device" section in the same change.
  - `src/index.css` imports Google Fonts but isn't imported anywhere, so the font is never loaded.
    Don't import it without self-hosting the font first.
  - When you verify a change in a browser, check the Network tab, or record request hosts, to confirm
    the only host is the app's own.
- `App.tsx` holds all state. `handleGifCreation` reads the on-screen positions of the photo and the
  sunglasses with `getBoundingClientRect`, draws one canvas frame per 2px step as the sunglasses slide
  down from above the photo, adds 10 frames held at the end, and passes the frames to `gifshot`.
- When the photo loads, `App.tsx` shows the sunglasses in a default spot, then lazily imports
  `src/faceDetection.ts`, which runs MediaPipe's face detector (BlazeFace short-range) on the
  full-size photo and returns the two eye keypoints of the largest face. `src/placement.ts` turns
  those into a size and position. A result that arrives after the person has dragged the sunglasses,
  or after they picked another photo, is ignored.
- The MediaPipe engine (`vision_wasm_internal.wasm`, ~3 MB compressed) and the model
  (`src/assets/blaze_face_short_range.tflite`) are bundled by Vite and served from this site. Don't
  switch them to a CDN: the app makes no third-party requests. The engine is imported from the same
  npm package as the JS API, so upgrading `@mediapipe/tasks-vision` keeps them in step.
- `SUNGLASSES_IMAGE` in `placement.ts` holds where the lenses sit in `public/images/sunglasses.png`
  (measured from its pixels). If you replace that image, measure again.
- `Sunglasses.tsx` uses `react-moveable` for dragging and scaling. Scaling works through the CSS
  `transform` (`e.drag.transform`), not by changing width/height, which is why GIF making reads the
  bounding box instead of the element's `width`.
- `gifshot` has no types; `src/gifshot.d.ts` declares only the parts the app uses. Extend it there.
- Static files live in `public/` and are referenced with `import.meta.env.BASE_URL`.

## Ground rules

- Keep dependencies few. Ask before adding a runtime dependency.
- Don't loosen `tsconfig.json` (`strict`) or the ESLint config to make an error go away.
- Bootstrap is still imported only for its base styles and `img-fluid`; the look comes from
  `App.css`. Removing it changes spacing and fonts, so treat that as a design change.

## Known rough edges

- Only the largest face gets sunglasses, and they aren't rotated to match a tilted head (the GIF
  drawing has no rotation).
- BlazeFace short-range is made for faces that fill a good part of the photo; small faces in group
  shots or wide shots are often missed.
- The uploaded photo is always shown and rendered at 128px wide, so GIFs are small and the drag
  handles crowd small sunglasses.
- `numFrames` in the `gifshot` options has no effect when `images` is passed.
