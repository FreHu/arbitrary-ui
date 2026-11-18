# apps/element

The `<arbitrary-ui>` tag: the viewer as one classic script for someone else's page. Nothing imports it; `vite.config.ts` builds `src/main.ts` into `build/arbitrary-ui.js` (an IIFE with its stylesheet, fonts and workers inside). Front door: `src/element.ts`, the `ArbitraryUiElement` class. Its use is in [docs/embedding.md](../../docs/embedding.md); building and the demo are in [docs/development.md](../../docs/development.md).

## Where things are

- **The tag's properties, attributes and event** (`text`, `value`, `name`, `hints`, `css`, `brand`, `localFile`; attributes `theme`, `lang`, `mode`, `locale`, `time-zone`, `fonts`, `brand`, `brand-link`, `no-brand`; event `show-in-source`): `src/element.ts`. `observedAttributes` lists the attributes, `#doc()` turns the state into a `ViewerDoc`, `#render()` mounts the viewer once and updates it after.
- **Registering the tag**: `src/main.ts` (what the built script runs; it installs the shipped plugins).
- **Keeping the page's styles out and the viewer's in**: `src/element.css` (reset on `.au-page`, default display) and `src/styles.ts` (`scoped` rewrites `:root` to the page element; `documentRules` picks the `@font-face` rules that must also sit in the document).
- **The demo page** (a page with hostile styles around a tag): `demo/index.html`, copied into `build/` as it is.
- **The build** (single script, palette folded into the sheet, component styles injected into the shadow root): `vite.config.ts`.

## Rules here

- The viewer lives in a shadow root: the page's CSS must not reach it and its reset must not reach the page. CSS written for a page goes through `scoped`; `@font-face` has to be adopted into the document too, as Chromium ignores it in a shadow root.
- The sheet is built once and shared by every tag (`viewerSheet`); only the document-wide rules are added to the page, once.
- The built script is a classic script (`formats: ['iife']`) so it runs from a page opened as a file: nothing that splits it into chunks.
- `main.ts` defines the tag only if the name is free: a second bundle defining it would throw.
- No import of `@arbitrary-ui/shipped/examples` (lint, `product/eslint.config.js`).
- Properties set in one turn make one update (`#changed` batches in a microtask); a disconnected tag destroys its viewer only if it is still gone after the microtask, so a moved tag keeps its state.

## Testing

- `src/element.svelte.spec.ts` is a browser spec: the tag in a page with a hostile stylesheet (isolation, colour scheme, brand, the Alt+click event, filling the window). It runs in the shared Chromium; take the browser lock from the root `AGENTS.md` when several agents work.
- `src/styles.spec.ts` is a node spec of `scoped`.
- There are no `*-testing.ts` helpers; the browser spec has its own `tag()` and `add()`, which remove what they add.
- Run them: `npx vitest run --project element` (node) and `npx vitest run --project browser apps/element` (browser).
