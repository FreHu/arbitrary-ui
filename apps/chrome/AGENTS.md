# apps/chrome

Browser extension (side panel + DevTools tab). Loading, permissions, and dev reload loop: [docs/development.md](../../docs/development.md).

## Rules here

- **Plain scripts in `public/` (`hook.js`, `relay.js`, `pick.js`, `background.js`) are never bundled** — kept plain so security/store reviewers can read exact injected code, `hook.js` stays minimal in the page's world, and Chrome can register classic content scripts by fixed name.
  - Constants shared with `src/capture.ts` (`KEEP`, `MAX_BYTES`, `MAX_STORED`, `CAPTURED_TYPE`, `TEXT_DOCUMENT`, `SCRIPT_SELECTOR`, `PICKED_IDS`, `watch:` key, port name, trimming/counting) are duplicated; update both (`capture.spec.ts` checks parity).
  - Plain scripts are type-checked via JSDoc (`tsconfig.json`); shared JSDoc types use one `@import` and inline `import('../src/capture').X` in the other.
  - Every field of `CapturedResponse` and `MissedResponse` must be validated in `relay.js` (`CAPTURE_FIELDS`, `MISSED_FIELDS`) since page scripts can post to it.
- **Picked blocks (`PICKED_IDS` down, `fromPage`) are exempt from response trimming** so polling APIs don't evict user selections.
- **DevTools-only build** (`npm run build:extension:devtools`, `devtoolsOnly` in `vite.config.ts`) excludes page scripts and asks for no permissions; add any new page-reading file in `public/` to `SIDE_PANEL_ONLY`.
- The watch build alone holds the reloader, `dev-reload.js`: `devReload` in `vite.config.ts` copies it in and adds what loads it, so no file of the sources names it, and `release.ts pack` fails on a build that does.
- `public/` files and `dev-reload.js` are hashed into the watch-mode reload stamp (changing any reloads the whole extension).
- `public/icons/` are generated from the web app's `static/icon.svg` via `scripts/icons.ts` (128 px store icon has 96 px artwork inside 16 px padding).

- **`CaptureBrowser.svelte` puts the document together itself**, from `DocumentBars`, `DocumentBody` and `DocumentViews`: it reads each response for its list and marks keys with notes, which `Viewer.svelte` takes neither of. What `Viewer.svelte` hands them for the reader's choices (`ViewEdits`) is handed here too.

## Testing

- Node specs (`capture.spec.ts`, `devtools-log.spec.ts`, `capture-filter.spec.ts`, `capture-labels.spec.ts`, `capture-thrown.spec.ts`) load plain scripts as text against stand-in `window`/`chrome`/`document` objects and verify `manifest.json`.
- Browser specs (`DevtoolsPanel.svelte.spec.ts`, `pick.svelte.spec.ts`) use fake `chrome.devtools` / `RelayHandle`. `whats-new.spec.ts` (node) fakes `chrome.storage.local`; What's new itself is viewer's `changelog/whats-new.svelte.ts`.
- `npm run try:extension` (`scripts/try-extension.ts`) tests the built extension in Chromium against `test-site/` (`https://orbit-shop.test`, `serveTestSite` in `scripts/lib/test-site.ts`). Toolbar click and browser permission prompts are checked manually.
