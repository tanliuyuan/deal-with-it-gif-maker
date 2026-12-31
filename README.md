# Deal With It GIF Maker

Turn any photo into a "deal with it" meme: pixel sunglasses slide down onto a face and stay there.

**Try it: [dealwithit.netlify.app](https://dealwithit.netlify.app)**

Your photo never leaves your browser. See [Your photo stays on your device](#your-photo-stays-on-your-device).

## How to use it

1. **Pick a photo.** Click **Choose Your Photo**, or drag an image onto the page. Any format your
   browser can show works (JPG, PNG, GIF, WebP…).
2. **Fix up the photo if you need to (optional).** Click **Rotate, flip or crop** to turn the photo,
   mirror it, or crop it: drag the box or its handles, or pick **Square** (handy for emoji). Click
   **Done** to use it or **Cancel** to go back. Edits always start from your original photo, so
   changing your mind doesn't lose quality.
3. **Check the sunglasses.** The app finds up to three faces and puts sunglasses on each one by itself.
   Click **Add sunglasses** for a face it missed, or the × on a pair to remove it.
   If it gets them wrong, or can't find a face, drag them into place, drag
   a corner handle to resize them, or drag the handle above them to turn them (they snap to level).
   On a phone, pinch anywhere on the photo to resize them, and twist two fingers to turn them.
4. **Pick a GIF size.** The editor always shows your photo big; the size only applies to the GIF:

   | Size     | Longest side | Good for                                                                    |
   | -------- | ------------ | --------------------------------------------------------------------------- |
   | Emoji    | 128px        | Custom emoji and reactions                                                  |
   | Small    | 256px        | Chat messages                                                               |
   | Medium   | 480px        | Most uses (the default)                                                     |
   | Large    | 800px        | Bigger screens                                                              |
   | Original | Your photo's | Full quality (photos over 16 megapixels are scaled down and called **Max**) |

   Sizes bigger than your photo are greyed out, since the app never scales a photo up.

5. **Click Deal With It!** It takes well under a second for most sizes, and a second or two for
   the biggest.
6. **Download it** with **Download GIF**, or click **Create Another** to start over.

Tips:

- Close-up, front-facing photos work best, both for finding the face and for the GIF.
- With several people in the photo, the biggest face gets the sunglasses.
- The sunglasses always slide straight down from the top, so where you leave them is where they land.
- Transparent parts of a PNG turn white in the GIF.

## Your photo stays on your device

The app has no server and no account, and it never uploads your photo. Every step happens inside
your browser tab:

| Step                        | Where it happens                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Opening your photo          | Your browser reads the file from your device (`FileReader`). It isn't sent anywhere.                 |
| Finding the face            | A face detector runs in your browser (WebAssembly). Only the detector is downloaded, not your photo. |
| Drawing and encoding frames | A `<canvas>` and web workers in your browser.                                                        |
| Downloading the GIF         | The GIF is already in your browser, so **Download GIF** just saves it to your device.                |

The only things the browser downloads are the app itself: its code, styles, the sunglasses image and
the face detector. They all come from the same site, dealwithit.netlify.app. There are no analytics,
ads, trackers or third-party fonts.

Like any website, Netlify (the host) sees the ordinary request for each of those files, such as your
IP address and browser, but never your photo or your GIF.

**Check it yourself:** open your browser's developer tools, go to the **Network** tab, and make a GIF.
You'll see the app's own files and nothing being sent out. Once the page and the face detector have
loaded, you can even turn off Wi-Fi and keep making GIFs.

## Working on it

You need Node 24 (22.22.2 or newer also works). `nvm use` picks the version in `.nvmrc`.

```sh
npm install
npm run dev     # opens on http://localhost:3000 and reloads as you edit
```

Before you push, run:

```sh
npm run check   # type check, lint, format check, tests, then a production build
```

Netlify runs the same check before every deploy, so a change that fails it never goes live. If
formatting is the only thing failing, `npm run format` fixes it.

| Command              | What it does                              |
| -------------------- | ----------------------------------------- |
| `npm run dev`        | Dev server with hot reload                |
| `npm test`           | Run the tests once                        |
| `npm run test:watch` | Rerun the tests as you edit               |
| `npm run typecheck`  | TypeScript only                           |
| `npm run lint`       | ESLint only                               |
| `npm run format`     | Format everything with Prettier           |
| `npm run build`      | Production build into `dist/`             |
| `npm run preview`    | Serve that build on http://localhost:4173 |
| `npm run check`      | Everything above except the servers       |

### Testing changes properly

The tests run in a simulated browser (jsdom) that has no canvas and no layout, so they mock the GIF
maker and the dragging. They tell you the steps still work, not that the GIF looks right. If you touch
GIF making, the sunglasses or the layout, also try it for real: `npm run build && npm run preview`,
then make a GIF and look at it.

## How it works

The app is a single page made with React, TypeScript and Vite.

1. The photo is read in the browser with `FileReader` and shown up to 480px wide in the editor.
2. If you rotate, flip or crop it, the app redraws your original photo on a `<canvas>` with those edits
   and uses the result from then on.
3. Google's [MediaPipe face detector](https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector)
   finds the eyes, and the sunglasses are sized so each lens lands on one. The detector (about 3 MB)
   only downloads once you pick a photo, and it's served from this site, not a third party.
4. [`react-moveable`](https://github.com/daybrush/moveable) lets you drag and scale the sunglasses.
5. When you click **Deal With It!**, the app measures where the sunglasses sit on the photo and scales
   that to the GIF size you picked. It draws 20 frames on a `<canvas>` of the sunglasses sliding down
   from above the photo, using the full-resolution photo, then 10 more of the final position so the GIF
   pauses at the end. Each frame lasts 0.1 seconds.
6. [`gifenc`](https://github.com/mattdesl/gifenc) encodes the GIF in a background worker, so the page
   stays responsive. Only the sunglasses move, so after the first frame each frame stores just the
   pixels that changed. That keeps GIFs small: on a typical photo, an Emoji GIF is about 12 KB and a
   Medium one about 100 KB.

| Path                           | What's there                                                      |
| ------------------------------ | ----------------------------------------------------------------- |
| `src/App.tsx`                  | All state                                                         |
| `src/gifSize.ts`               | The GIF size choices                                              |
| `src/photoEdits.ts`            | Rotate, flip and crop                                             |
| `src/components/`              | Upload box, photo, sunglasses, button and result                  |
| `src/faceDetection.ts`         | Finds the eyes with MediaPipe                                     |
| `src/placement.ts`             | Turns eye positions into the sunglasses' size and position        |
| `src/*.test.ts(x)`             | Tests                                                             |
| `src/makeGif.ts`               | Prepares the frames and runs the encoder in a worker              |
| `src/encodeGif.ts`             | The GIF encoder (only stores what changes between frames)         |
| `src/gifenc.d.ts`              | Types for `gifenc`, which ships none                              |
| `public/images/sunglasses.png` | The sunglasses                                                    |
| `netlify.toml`                 | Build settings for Netlify                                        |
| `AGENTS.md`                    | Notes for AI coding agents (Claude Code reads it via `CLAUDE.md`) |

## Deploying

The site is hosted on Netlify at [dealwithit.netlify.app](https://dealwithit.netlify.app). Netlify runs
`npm run check` (the full check, ending in the build) with Node 24 and publishes `dist/`. If the check
fails, the deploy stops and the site keeps the last good version. Those settings live in `netlify.toml`, which
overrides anything set in Netlify's dashboard.
