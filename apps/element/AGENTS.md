# apps/element

`<arbitrary-ui>` tag: the viewer as an ES module for someone else's page, its chunks loaded when a document needs them.

- nothing imports it. `vite.config.ts` builds `src/main.ts` into `build/arbitrary-ui.js` + `build/chunks/` (ES module) + `build/assets/` (the fonts, as files: library mode would inline them, so it is an app build with `base: './'`), stylesheet + workers inside.
- front door: `src/element.ts`, class `ArbitraryUiElement`.
- use: [docs/embedding.md](../../docs/embedding.md). building + demo: [docs/development.md](../../docs/development.md).

## Where things are

- **Tag's properties, attributes, event**: `src/element.ts`.
  - properties: `text`, `value`, `name`, `options`, `css`, `schema`, `schemaFiles`, `files` (compared through core's `combineFiles`; an Alt+click names its file, `inFile` in `src/show-in-source.ts`), `brand`, `licenseKey`, `localFile`
  - static `themes`: the built-in themes, for a page's own picker (the landing's).
  - attributes: `theme`, `lang`, `mode`, `locale`, `time-zone`, `dates`, `keys`, `fonts`, `text-size`, `view`, `missing`, `web-media`, `brand`, `brand-link`, `no-brand`, `license-key`
  - web media's "Always" is kept in memory for every tag on the page (`webMediaAlways`), never in the page's storage
  - brand attributes obey the license key (core's `brandUnder`), checked in `#render`; the product's own line shows while a key is checked. specs check keys against their own pair through `checkKeysWith`, which the built script doesn't expose.
  - event: `show-in-source`
  - `observedAttributes` lists attributes, `#doc()` turns state into `ViewerDoc`, `#render()` mounts viewer once + updates after.
- **Registering the tag**: `src/main.ts` (what built script runs; installs shipped plugins).
- **Page's styles out, viewer's in**: `src/element.css` (reset on `.au-page`, default display) + `src/styles.ts` (`scoped` rewrites `:root` to page element; `documentRules` picks `@font-face` rules that must also sit in document).
- **Demo page** (page with hostile styles around a tag): `demo/index.html`, copied into `build/` as it is.
- **Build** (ES module + chunks, palette folded into sheet, component styles injected into shadow root): `vite.config.ts`. `--mode site` (the web app's `build:tag`) leaves the demo page out.

## Rules here

- Viewer lives in a shadow root: page's CSS must not reach it, its reset must not reach page.
  - CSS written for a page goes through `scoped`.
  - `@font-face` must be adopted into document too - Chromium ignores it in a shadow root. a family the page declares itself (`document.fonts`, `pageFamilies`) is left out: the page's faces serve, fetched once.
- Sheet built once, shared by every tag (`viewerSheet`). Only document-wide rules added to page, once.
- An ES module (`vite.config.ts`): each `import()` becomes a chunk in `chunks/`, fetched when a document needs it. Module scripts don't load from a page opened as a file; that is accepted (the exported page is what works from disk, a renderer of its own).
- A module script runs after the page's own: properties set before the tag was defined sit on the element and hide the tag's. `#takeOverProperties` sets them again; a new property goes into `PROPERTIES`, as an accessor (a class field would wipe what the page set).
- `main.ts` defines tag only if name is free - second bundle defining it would throw.
- No import of `@arbitrary-ui/shipped/examples` - the tag has no example library ([shipped's rule](../../packages/shipped/AGENTS.md#rules-here)).
- Properties set in one turn make one update (`#changed` batches in a microtask).
- Disconnected tag destroys its viewer only if still gone after the microtask -> moved tag keeps its state.

## Testing

- `src/element.svelte.spec.ts` = browser spec: tag in page with hostile stylesheet (isolation, color scheme, brand, Alt+click event, filling window).
- `src/styles.spec.ts` = node spec of `scoped`.
- No `*-testing.ts` helpers. Browser spec has own `tag()` + `add()`, which remove what they add.
- Run: `npx vitest run --project element` (node), `npx vitest run --project browser apps/element` (browser).
