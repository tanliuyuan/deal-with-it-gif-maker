# Deal With It GIF Maker

Turn any photo into a "deal with it" meme: pixel sunglasses slide down onto a face and stay there.

**Try it: [dealwithit.netlify.app](https://dealwithit.netlify.app)**

Your photo never leaves your browser. See [Your photo stays on your device](#your-photo-stays-on-your-device).

## How to use it

1. **Pick a photo.** Click **Choose Your Photo**, or drag an image onto the page. Any format your
   browser can show works (JPG, PNG, GIF, WebP…).
2. **Check the sunglasses.** The app finds the face and puts the sunglasses on the eyes by itself. If
   it gets them wrong, or can't find a face, drag them into place and drag a corner handle to resize
   them.
3. **Click Deal With It!** Making the GIF takes a second or two.
4. **Download it** with **Download GIF**, or click **Create Another** to start over.

Tips:

- Close-up, front-facing photos work best, both for finding the face and for the GIF. The photo is shrunk to 128px wide, so faces in a wide shot
  end up tiny.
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

It's the same check GitHub Actions runs on every push to `main` and every pull request. If formatting
is the only thing failing, `npm run format` fixes it.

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

1. The photo is read in the browser with `FileReader` and shown 128px wide.
2. Google's [MediaPipe face detector](https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector)
   finds the eyes, and the sunglasses are sized so each lens lands on one. The detector (about 3 MB)
   only downloads once you pick a photo, and it's served from this site, not a third party.
3. [`react-moveable`](https://github.com/daybrush/moveable) lets you drag and scale the sunglasses.
4. When you click **Deal With It!**, the app measures where the sunglasses sit on the photo, then draws
   one frame on a `<canvas>` for every 2px of the slide, from just above the photo down to that spot,
   and adds 10 frames of the final position so the GIF pauses at the end.
5. [`gifshot`](https://github.com/yahoo/gifshot) encodes the frames into a GIF using web workers.

| Path                           | What's there                                                      |
| ------------------------------ | ----------------------------------------------------------------- |
| `src/App.tsx`                  | All state, plus drawing the frames and making the GIF             |
| `src/components/`              | Upload box, photo, sunglasses, button and result                  |
| `src/faceDetection.ts`         | Finds the eyes with MediaPipe                                     |
| `src/placement.ts`             | Turns eye positions into the sunglasses' size and position        |
| `src/*.test.ts(x)`             | Tests                                                             |
| `src/gifshot.d.ts`             | Types for `gifshot`, which ships none                             |
| `public/images/sunglasses.png` | The sunglasses                                                    |
| `netlify.toml`                 | Build settings for Netlify                                        |
| `AGENTS.md`                    | Notes for AI coding agents (Claude Code reads it via `CLAUDE.md`) |

## Deploying

The site is hosted on Netlify at [dealwithit.netlify.app](https://dealwithit.netlify.app). Netlify runs
`npm run build` with Node 24 and publishes `dist/`. Those settings live in `netlify.toml`, which
overrides anything set in Netlify's dashboard.
