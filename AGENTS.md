# Notes for AI agents

Read `README.md` first for what the app does and how to run it.

## Verifying a change

- `npm run check` is the one command that says a change is done: type check, lint, Prettier, tests,
  then a production build. Run it before you call anything finished, and fix what it reports rather
  than loosening a rule.
- Use Node 24 (`nvm use` reads `.nvmrc`). The tools need 22.22.2+, 24.15+ or 26+; `engines` in
  `package.json` says the same.
- Tests are in `src/*.test.ts(x)` (Vitest + Testing Library + jsdom). jsdom has no canvas, layout or
  WebAssembly, so the app tests mock `makeGif`, `react-moveable`, the canvas and `src/faceDetection.ts`.
  The GIF encoder itself is tested for real in `src/encodeGif.test.ts`, which decodes the GIF with
  `omggif` (a test-only dependency) and plays its frames the way a browser does.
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
  - When you verify a change in a browser, check the Network tab, or record request hosts, to confirm
    the only host is the app's own.
- `App.tsx` holds all state. `handleGifCreation` reads the on-screen positions of the photo and the
  sunglasses with `getBoundingClientRect` and hands them to `makeGif.ts`, which scales them from the
  editor's size to the GIF size. It reads the pixels of the photo (at GIF size) and the sunglasses
  (at their own small size) once, and hands them to `gifWorker.ts`, which runs `encodeGif.ts` in a
  Web Worker so the page never freezes. The encoder scales the sunglasses up itself, nearest
  neighbor, so they stay crisp and no canvas is ever as big as the sunglasses in a large GIF.
- `encodeGif.ts` uses `gifenc`. Only the sunglasses move, so it writes the first frame in full, then
  each later frame holds only the pixels that changed, with the rest transparent and disposal
  "keep" (gifenc defaults transparent frames to "clear", which would erase the photo). Frames always
  start at the top-left in gifenc, so each frame only reaches down to the last changed row. Frames
  that look the same (the 10 held at the end) are merged into one longer frame. One palette covers
  the whole GIF: the sunglasses' own exact colors, the photo reduced to the rest, then one
  "transparent" slot added after all color matching, so nothing can match it by accident (that
  bug made black sunglasses invisible).
- The editor size and the GIF size are independent. The editor shows the photo up to 480px wide
  (`.uploaded-photo` in `App.css`); the GIF size comes from `gifSize.ts` (Emoji, Small, Medium, Large,
  Original by longest side, never upscaled). Anything measured in the editor must be scaled by
  `GIF width / shown width` before drawing.
- Rotate, flip and crop (`photoEdits.ts`, `components/PhotoEditor.tsx`) are stored as `Edits` and
  always applied to the original photo, never to an already-edited one. `renderEdited` draws the
  result to a canvas and `App.tsx` swaps it in as the photo (an object URL; revoke old ones), which
  reloads it and runs face detection again. The order is rotate, then flip, then crop; `rotate()`
  turns the other way underneath when the photo is flipped, so the turn looks right on screen.
  Crops are fractions of the rotated and flipped photo; `tidy()` rounds them so flipping twice gives
  back exactly the same values.
- While editing, the sunglasses editor is hidden, not unmounted. Unmounting would reload the photo
  on Cancel and throw away where the person put the sunglasses.
- react-moveable gotchas found the hard way: with `bounds` `position: "css"`, `right` and `bottom`
  are distances from the container's right and bottom edges (so `0`, not the width and height), and
  bounds need `snappable`. Handles render where `<Moveable>` is in the tree, so keep it outside any
  `overflow: hidden` element or the handles on the edges get clipped and can't be grabbed.
- The sunglasses are scaled up nearest-neighbor in `encodeGif.ts` so the pixel art stays crisp.
  Keep smoothing on for the photo (the canvas default).
- When the photo loads, `App.tsx` shows the sunglasses in a default spot, then lazily imports
  `src/faceDetection.ts`, which runs MediaPipe's face detector (BlazeFace short-range) on the
  full-size photo and returns the two eye keypoints of each of the largest faces, up to
  `MAX_FACES` (3, in `placement.ts` so importing it doesn't pull the detector into the main bundle).
  Each face gets its own pair of sunglasses. `src/placement.ts` turns
  those into a size and position. They're always placed level: BlazeFace's eye points are too
  coarse to tilt them reliably (a few pixels off is several degrees on a small face), so turning is
  left to the person. A result that arrives after the person has dragged the sunglasses,
  (or added or removed a pair), or after they picked another photo, is ignored.
- Several pairs: `App.tsx` keeps a list of `{ id, placement }` and an element per id. **Add
  sunglasses** adds one (up to `MAX_FACES`), and each pair has a × (a custom Moveable able in
  `Sunglasses.tsx`) unless it's the last one. A pinch moves only the pair nearest the point between
  the fingers. The GIF job has one entry per pair; they all slide in together, later ones on top.
- More react-moveable gotchas: render `<Moveable>` after its target, or its target ref isn't set yet
  when it mounts and the handles never show (`display: none`). A custom able draws inside the
  control box, so position it with `moveable.state.pos*` (relative to the box), not `getRect()`
  (relative to the container). Its buttons need `pointerup`: Moveable swallows the click after a
  tap. The photo box uses `overflow: clip`, not `hidden`: a hidden overflow can still scroll, and
  focusing a × near the edge scrolled the photo sideways.
- The MediaPipe engine (`vision_wasm_internal.wasm`, ~3 MB compressed) and the model
  (`src/assets/blaze_face_short_range.tflite`) are bundled by Vite and served from this site. Don't
  switch them to a CDN: the app makes no third-party requests. The engine is imported from the same
  npm package as the JS API, so upgrading `@mediapipe/tasks-vision` keeps them in step.
- `SUNGLASSES_IMAGE` in `placement.ts` holds where the lenses sit in `public/images/sunglasses.png`
  (measured from its pixels). If you replace that image, measure again.
- `Sunglasses.tsx` uses `react-moveable` for dragging, scaling and turning (snaps to level within
  5°). Moveable writes its own CSS `transform` (`e.drag.transform`, with `scale()` and `rotate()`),
  so never parse the transform or read `width`: `measure()` in `placement.ts` reads where the
  sunglasses are from the screen (bounding box plus the angle from the computed transform matrix),
  and everything that needs their position (GIF making, rescaling, pinching) uses it. A `Placement`
  is the box before turning plus `angle` in radians, turned around its center, the same as CSS
  `translate(x, y) rotate(angle)`.
- Turned sunglasses in the GIF: `makeGif.ts` passes the box the turned sunglasses fit in
  (`turnedSize` in `encodeGif.ts`), and the encoder fills it by turning each pixel back onto the
  image, nearest neighbor, so they stay crisp at any angle. With angle 0 the output is exactly what it
  was before turning existed (a test checks that).
- Pinching is handled by `Sunglasses.tsx` itself, not Moveable: two fingers anywhere on the photo
  (`pinchArea`) resize and turn the sunglasses around the point between them (`pinch()` in `placement.ts`).
  Moveable's `pinchable` only worked with both fingers on the sunglasses, so it's off. The photo has
  `touch-action: pan-x pan-y`, so a pinch there doesn't zoom the page but one finger still scrolls.
  jsdom can't do multi-touch; check gestures in a real browser (Chrome's `Input.dispatchTouchEvent`).
- `gifenc` has no types; `src/gifenc.d.ts` declares only the parts the app uses. Extend it there.
- Canvas size limits: iOS Safari refuses canvases over 16,777,216 pixels, and `getContext("2d")` or
  `toBlob` then return null. Editing canvases are capped at `MAX_CANVAS_PIXELS` (photos above that
  are scaled down when edited), the editor preview at `PREVIEW_PIXELS`, and GIFs at `MAX_GIF_PIXELS`
  (16 MP, so a 12 MP phone photo stays whole and "Original" becomes "Max" only for bigger photos).
  Every canvas side is also capped at `MAX_CANVAS_SIDE` (16,384px) for long panoramas. Keep new canvases under these caps, and
  show failures with `setError`, not only in the console.
- `busy` in `App.tsx` covers the editor opening and the time from Done until the edited photo has
  loaded. Anything that reads the photo (making a GIF, opening the editor, the size picker) must be
  disabled while it's set.
- The sunglasses and the crop box are placed in screen pixels, and the photo's size on screen
  follows the window. `useOnResize.ts` reports size changes, and `App.tsx` and `PhotoEditor.tsx`
  rescale with it. It measures with ResizeObserver's `contentRect`, not `img.width`: a hidden image
  (the photo while the editor is open) reports its natural width, which once moved the sunglasses
  to 0×0. Tests use the fake in `src/test/resizeObserver.ts`; `resizeAll()` simulates a resize.
- The site has a light and a dark theme, picked by the system setting (`prefers-color-scheme`). All
  colors are CSS variables at the top of `App.css`, with the dark values in the media query below
  them; use those variables for new colors (no inline colors in components). `color-scheme: light
dark` is what keeps browsers' automatic dark modes (iOS, Chrome) from darkening the page
  themselves, which hid the gradient title. Check both themes when changing the look (puppeteer's
  `emulateMediaFeatures`, plus CDP `Emulation.setAutoDarkModeOverride` for the automatic one).
- Static files live in `public/` and are referenced with `import.meta.env.BASE_URL`.

## Ground rules

- Keep dependencies few. Ask before adding a runtime dependency.
- Don't loosen `tsconfig.json` (`strict`) or the ESLint config to make an error go away.
- Bootstrap is still imported only for its base styles and `img-fluid`; the look comes from
  `App.css`. Removing it changes spacing and fonts, so treat that as a design change.

## Known rough edges

- Only the three largest faces get sunglasses automatically; more can't be added.
- BlazeFace short-range is made for faces that fill a good part of the photo; small faces in group
  shots or wide shots are often missed.
- The GIF uses one 255-color palette for the whole animation, with no dithering, so smooth
  gradients (skies, skin) can show some banding, especially at large sizes.
