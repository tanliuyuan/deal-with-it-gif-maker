# Notes for AI agents

Read `README.md` first for what the app does and how to run it.

## Verifying a change

- `npm run check` is the one command that says a change is done: type check, lint, Prettier, tests,
  then a production build. Run it before you call anything finished, and fix what it reports rather
  than loosening a rule.
- Use Node 24 (`nvm use` reads `.nvmrc`). The tools need 22.22.2+, 24.15+ or 26+; `engines` in
  `package.json` says the same.
- Tests are in `src/App.test.tsx` (Vitest + Testing Library + jsdom). jsdom has no canvas or layout,
  so the tests mock `gifshot`, `react-moveable` and the canvas. They check the flow, not the pixels.
- Because of that, anything that touches GIF making, positioning or dragging needs a real browser:
  `npm run build && npm run preview`, then upload a photo, click **Deal With It!**, and check the GIF
  and the console. Screenshot the result if you can.
- `npm run format` fixes formatting; don't hand-format.

## How it works

- Everything happens in the browser. Nothing is uploaded anywhere; keep it that way.
- `App.tsx` holds all state. `handleGifCreation` reads the on-screen positions of the photo and the
  sunglasses with `getBoundingClientRect`, draws one canvas frame per 2px step as the sunglasses slide
  down from above the photo, adds 10 frames held at the end, and passes the frames to `gifshot`.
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

- The slide starts at `-sunglasses.height`, the unscaled height, so after the sunglasses are scaled
  up the first frames can start partly visible.
- The uploaded photo is always shown and rendered at 128px wide, so GIFs are small.
- `numFrames` in the `gifshot` options has no effect when `images` is passed.
