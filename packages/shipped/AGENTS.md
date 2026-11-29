# packages/shipped

List of plugins every build ships, in the forms hosts need.

- each app's entry imports `@arbitrary-ui/shipped/install` (`install-core` when no viewer)
- each app's stylesheet imports `@arbitrary-ui/shipped/layout.css`
- front door: `src/plugins.ts`
- exports = files under `src/` without extension (`./*` is `src/*.ts`, `./*.css` is `src/*.css`)

## Where things are

- **add or remove a shipped plugin**: change all of these (`docs/plugins.md` has same list).
  - `src/plugins.ts`: its viewer half, in `shipped`. order = install order.
  - `src/core.ts`: its core half, in `shippedCore`, same order.
  - `src/layout.css`: `@import` of its `styles.css`, if it has one.
  - `src/examples.ts`: its examples, in `shippedExamples`, keyed by plugin's name.
  - `package.json`: its package in `dependencies`.
- **host with viewer installs**: `src/install.ts`.
- **host with no viewer installs** (command line, VS Code extension's Node side): `src/install-core.ts`. `src/core.ts` holds the list itself.
- **every host's stylesheet**: `src/layout.css`.
- **options schema with plugins' formats + views**: `src/aui-schema.ts`. `scripts/aui-schema.ts` imports it to write the VS Code schema.

## Rules here

- **no import of `./examples` where nothing lists them** (exported page, VS Code webview, CLI: single files that can't split code, every example would ride along inlined; the tag: no library to list them in).
  - ESLint holds `apps/web/src/export`, `apps/vscode/src`, `apps/cli/src`, `apps/element/src` to it (`eslint.config.js`).
  - only web app lists the examples.
- **two plugin lists stay alike**: same names, same order, same `files` (`plugins.spec.ts`).
- **plugin never imports this package** (`eslint.config.js`): depends on core + viewer alone.
- **plugin's views + icons match its core half** (`plugins.spec.ts`): each view named in core half has a component, each icon a file type names has an icon.

## Testing

- `plugins.spec.ts` (node): two lists, views + icons, examples' keys, options schema explains every format + view it offers.
- `accessibility.svelte.spec.ts` (browser): axe over every example (app's + plugins'), rendered as a host renders them, in the color-blind-safe theme (contrast held to as well), light + dark, then states a reader's action opens (menus, dialogs, search, outline).
  - dark pass = `color-contrast` alone: only colors change.
  - every theme: `npm run test:a11y:themes` (vitest mode `themes`), contrast reported. not in `npm test`.
  - lives here: needs plugins installed.
  - `KNOWN` lists violations left open on purpose. spec fails when one stops happening.
  - pages built with viewer's `table-testing.ts` (`heading`, `rightClick`, `show`, `renderOnce`): each example + state rendered once, audited in light, then dark by switching page's `data-theme` in place.
- `math-example.svelte.spec.ts` (browser): the math example draws every formula. here because a plugin's specs can't import the examples.
- node spec: `npx vitest run --project shipped`.
- accessibility spec: `npx vitest run --project browser packages/shipped`.
