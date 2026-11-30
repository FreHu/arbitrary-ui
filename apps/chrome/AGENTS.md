# apps/chrome

Browser extension: side panel + DevTools tab. List JSON + XML a page loads, show picked one in viewer.

- Chrome + Edge load `build/extension` unpacked (`npm run build:extension`).
- `build/extension-devtools` = DevTools tab alone (`npm run build:extension:devtools`).

front door: `src/capture.ts` (types, + rules the plain scripts mirror).
loading it, what it may read, dev reload loop: [docs/development.md](../../docs/development.md), "Browser extension".

## Where things are

- **Runs in page + worker** (plain JavaScript in `public/`, copied as written, never bundled):
  - `public/hook.js`: wraps `fetch` + XHR in page's own world, posts what loads.
  - `public/relay.js`: content script. Keeps tab's captures, reads data file shown as text + page's JSON `<script>` blocks, answers panels over port. bodies read only while a panel watches; before that, what loaded is listed as missed.
  - `public/pick.js`: right-click picker. put in only when person chooses **Show in Arbitrary UI…**, never registered. takes selection, else outlines block under pointer (code block, text box, table, else element), click hands it to `relay.js` (`RelayHandle`, on relay's isolated-world window), Esc stops. marks text from code block or text box (`code`): `summarize` shows a pick that isn't data as code then, else as plain text, never as an error.
  - `public/background.js`: opens panel on toolbar click + on the right-click menu item (then puts in `relay.js`, `hook.js`, `pick.js`), registers `hook.js` + `relay.js` for granted sites, tracks which tabs a panel watches, answers whether a reload was asked for (`chrome.storage.session`).
  - `public/manifest.json`: permissions + pages.
  - `public/icons/`: the toolbar + store icons, written by `scripts/icons.ts` (repo root) from the web app's `static/icon.svg`. the 128 px one is the Chrome Web Store's store icon (artwork 96 px inside 16 px of space). edit the SVG, run the script.
  - `public/dev-reload.js`: reloads loaded extension after watch rebuild.
- **What a capture is + how it is listed** (`src/capture.ts`): `Capture`, `Missed`, `withCapture`, `withMissed`, `withRelayed`; `summarize` + `pick` (what picker lists + opens first); `sitePattern`, `siteName`, `EVERY_SITE` (grants).
- **Messages between parts** (`src/capture.ts`): `PageMessage` (hook -> relay), `RelayMessage` (relay -> panel, over `WATCH_PORT`), `BackgroundMessage`, `PanelMessage`.
- **Data a page carries in itself** (`src/capture.ts`): `documentCapture` (file shown as text), `pageCaptures`, which numbers for the list what core's `infer/page-data.ts` reads (JSON-LD, SvelteKit's fetched copies, Next.js + Nuxt state, the TanStack Query + Apollo caches and Nuxt's `useAsyncData` results in them). Nuxt's state at its own fixed id, beside Next.js'.
- **Side panel** (`src/SidePanel.svelte`, page `sidepanel.html`, entry `src/main.ts`): the tab, its grants (`grant`, `captureFromStart`), putting scripts in (`putIn`), the port (`watch`).
- **DevTools tab** (`src/DevtoolsPanel.svelte`, page `panel.html`, entry `src/panel.ts`; `devtools.html` + `src/devtools.ts` only register the tab; which network log entries it takes: `TakenRequests` in `src/devtools-log.ts`): reads DevTools' network log, needs nothing in page.
- **List + picked view, shared by both panels** (`src/CaptureBrowser.svelte`; what the list's filter box leaves: `filterCaptures` in `src/capture-filter.ts`): picker, viewer, open-in-app buttons. Change to what reader sees of a capture goes here.
- **Panel styles**: `src/panel.css`.
- **Extension API types**: `src/chrome.d.ts` declares only calls used. Add a call there when one is used.
- **Build**: `vite.config.ts` (three pages, watch-mode reload stamp, DevTools-only manifest), `public/` copied as is.
- **Panels' words**: `extension:` keys in `packages/core/src/i18n/*.yaml`.

## Rules here

- **`hook.js`, `relay.js`, `pick.js`, `background.js` can't import** -> each rule shared with `src/capture.ts` is written twice: `KEEP`, `MAX_BYTES`, `MAX_STORED`, `CAPTURED_TYPE`, `TEXT_DOCUMENT`, `SCRIPT_SELECTOR`, `PICKED_IDS`, `watch:` key, port name, trimming + counting. Change both; `capture.spec.ts` fails when they disagree.
  - plain scripts share one scope for JSDoc types: a type two of them use is named once by `@import`, inline (`import('../src/capture').X`) in the other.
- **Picked blocks stay out of the responses' trimming** (ids from `PICKED_IDS` down, `fromPage`): a page polling an API mustn't push out what the person chose.
- **Right-click menu stays one item that runs nothing until chosen.** No script that watches pages for blocks to offer: that needs every site at install.
- **Why they stay plain, not built from TypeScript importing `capture.ts`**: the copy above is the price, kept on purpose.
  - what goes into someone else's page is the file in the repo, readable as it ships: a store reviewer or a company's security review reads it in minutes. `hook.js` runs in the site's own JavaScript world, beside its code.
  - a bundle would carry whatever `capture.ts` imports into every granted page; a later import there would grow what runs on every site without anyone seeing it.
  - Chrome runs a content script as a classic script, by the fixed name `background.js` registers: no imports, no shared chunks, no hashed names. building them = one single-file build per script, generated output in place of the file reviewed.
- **Plain scripts type-checked by JSDoc** against `src/capture.ts` (`tsconfig.json` includes them, `npm run check`).
  - every field of `CapturedResponse` + `MissedResponse` needs a check in `relay.js` (`CAPTURE_FIELDS`, `MISSED_FIELDS`) - page's own scripts can post to it.
- **Manifest asks for no site at install** (`capture.spec.ts`, "the manifest"). Sites arrive through `optional_host_permissions`, by person's grant.
- **DevTools-only build has no page scripts + manifest asks for nothing** (`devtoolsOnly` in `vite.config.ts`). New file in `public/` that reads a page goes into `SIDE_PANEL_ONLY` there.
- **`public/` files hashed into reload stamp** -> change to any reloads whole extension in watch mode.

## Testing

- `npx vitest run --project chrome`: `src/capture.spec.ts`, `src/devtools-log.spec.ts`, `src/capture-filter.spec.ts`, in Node.
  - loads `hook.js`, `relay.js`, `background.js` as text, runs them on stand-in `window`, `chrome`, `document` objects.
  - checks `manifest.json`.
- `npx vitest run --project browser apps/chrome`: `src/DevtoolsPanel.svelte.spec.ts`, DevTools tab in Chromium with fake `chrome.devtools` (`devtools(log)`) that fires network events from the spec; `src/pick.svelte.spec.ts`, `pick.js` in a real page with a stand-in `RelayHandle`, driven by mouse + key events.
- Types: `npx tsc --noEmit -p apps/chrome/tsconfig.json` (from repo root); covers plain scripts too.
- Whole extension in Chromium against fake sites: `npm run try:extension` (`scripts/try-extension.ts`, `scripts/lib/extension.ts`). Toolbar click + browser's permission prompt checked by hand.
- `test-site/`: made-up shop: admin page (orders + signed-in user as JSON), its webhook log (a payload as text, for the picker), a public product page (JSON-LD), served at `https://orbit-shop.test` by `serveTestSite` (`scripts/lib/test-site.ts`) inside a Playwright context. store screenshots use it (`scripts/screenshots/scenes/chrome-*.ts`; the panel shown as installed from the store, `openSidePanel`'s `asInstalled`); a check that needs an ordinary site can too.
