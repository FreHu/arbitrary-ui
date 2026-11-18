# apps/chrome

The browser extension: a side panel and a DevTools tab that list the JSON and XML a page loads and show the one picked in the viewer. Chrome and Edge load `build/extension` unpacked (`npm run build:extension`). `build/extension-devtools` is the DevTools tab alone (`npm run build:extension:devtools`). Front door: `src/capture.ts` (types, and the rules the plain scripts mirror). How to load it, what it may read and how a capture travels: [docs/development.md](../../docs/development.md), "Browser extension".

## Where things are

- **What runs in the page and the worker** (plain JavaScript in `public/`, copied as written, never bundled):
  - `public/hook.js`: wraps `fetch` and XHR in the page's own world and posts what loads.
  - `public/relay.js`: the content script. Keeps the tab's captures, reads a data file shown as text and the page's JSON `<script>` blocks, answers panels over the port.
  - `public/background.js`: opens the panel on the toolbar click, registers `hook.js` and `relay.js` for the granted sites, tracks which tabs a panel watches.
  - `public/manifest.json`: permissions and pages.
  - `public/dev-reload.js`: reloads the loaded extension after a watch rebuild.
- **What a capture is and how it is listed** (`src/capture.ts`): `Capture`, `Missed`, `withCapture`, `withMissed`, `withRelayed`; `summarize` and `pick` (what the picker lists and opens first); `sitePattern`, `siteName`, `EVERY_SITE` (grants).
- **Messages between parts** (`src/capture.ts`): `PageMessage` (hook to relay), `RelayMessage` (relay to panel, over `WATCH_PORT`), `BackgroundMessage`, `PanelMessage`.
- **Data a page carries in itself** (`src/capture.ts`): `documentCapture` (a file shown as text), `pageCaptures` (JSON-LD, SvelteKit's fetched copies, Next.js state and its TanStack Query cache).
- **The side panel** (`src/SidePanel.svelte`, page `sidepanel.html`, entry `src/main.ts`): the tab, its grants (`grant`, `captureFromStart`), putting the scripts in (`putIn`), the port (`watch`).
- **The DevTools tab** (`src/DevtoolsPanel.svelte`, page `panel.html`, entry `src/panel.ts`; `devtools.html` and `src/devtools.ts` only register the tab): reads DevTools' network log, needs nothing in the page.
- **The list and the picked view, shared by both panels** (`src/CaptureBrowser.svelte`): the picker, the viewer, the open-in-app buttons. A change to what the reader sees of a capture goes here.
- **Panel styles**: `src/panel.css`.
- **Extension API types**: `src/chrome.d.ts` declares only the calls used; add a call there when one is used.
- **The build**: `vite.config.ts` (the three pages, the watch-mode reload stamp, the DevTools-only manifest), `public/` copied as is.
- **The panels' words**: the `extension:` keys in `packages/core/src/i18n/*.yaml`.

## Rules here

- **`hook.js`, `relay.js` and `background.js` can't import**, so each rule they share with `src/capture.ts` is written twice: `KEEP`, `MAX_BYTES`, `MAX_STORED`, `CAPTURED_TYPE`, `TEXT_DOCUMENT`, `SCRIPT_SELECTOR`, the `watch:` key, the port name, the trimming and counting. Change both; `capture.spec.ts` fails when they disagree.
- **The plain scripts are type-checked by JSDoc** against `src/capture.ts` (`tsconfig.json` includes them, `npm run check`). Every field of `CapturedResponse` and `MissedResponse` needs a check in `relay.js` (`CAPTURE_FIELDS`, `MISSED_FIELDS`): a page's own scripts can post to it.
- **The manifest asks for no site at install** (`capture.spec.ts`, "the manifest"). Sites arrive through `optional_host_permissions`, by the person's grant.
- **The DevTools-only build has no page scripts and a manifest that asks for nothing** (`devtoolsOnly` in `vite.config.ts`). A new file in `public/` that reads a page goes into `SIDE_PANEL_ONLY` there.
- **`public/` files are hashed into the reload stamp**, so a change to any of them reloads the whole extension in watch mode.

## Testing

- `npx vitest run --project chrome`: `src/capture.spec.ts`, in Node. It loads `hook.js`, `relay.js` and `background.js` as text and runs them on stand-in `window`, `chrome` and `document` objects, and checks `manifest.json`.
- `npx vitest run --project browser apps/chrome`: `src/DevtoolsPanel.svelte.spec.ts`, the DevTools tab in Chromium with a fake `chrome.devtools` (`devtools(log)`) that fires network events from the spec. Take the browser lock ([AGENTS.md](../../../AGENTS.md)).
- Types: `npx tsc --noEmit -p apps/chrome/tsconfig.json` (from `product/`); it covers the plain scripts too.
- Whole extension in Chromium against fake sites: `npm run try:extension` (`scripts/try-extension.ts`, `scripts/lib/extension.ts`). The toolbar click and the browser's permission prompt are checked by hand.
