# packages/shipped

The list of plugins every build ships, in the forms the hosts need. Each app's entry imports `@arbitrary-ui/shipped/install` (or `install-core` when it has no viewer), and each app's stylesheet imports `@arbitrary-ui/shipped/layout.css`. The front door is `src/plugins.ts`. Exports are the files under `src/` without the extension (`./*` is `src/*.ts`, `./*.css` is `src/*.css`).

## Where things are

- **Add or remove a shipped plugin**: change all of these (`docs/development.md` has the same list).
  - `src/plugins.ts`: its viewer half, in `shipped`. The order is the install order.
  - `src/core.ts`: its core half, in `shippedCore`, in the same order.
  - `src/layout.css`: an `@import` of its `styles.css`, if it has one.
  - `src/examples.ts`: its examples, in `shippedExamples`, keyed by the plugin's name.
  - `package.json`: its package in `dependencies`.
- **What a host with a viewer installs**: `src/install.ts`.
- **What a host with no viewer installs** (the command line, the VS Code extension's Node side): `src/install-core.ts`; `src/core.ts` holds the list itself.
- **Every host's stylesheet**: `src/layout.css`.
- **The hints schema with the plugins' formats and views in it**: `src/hints-schema.ts`, which `scripts/hints-schema.ts` imports to write the VS Code schema.

## Rules here

- **No import of `./examples` from a single-file build** (the exported page, the VS Code webview, the CLI, the tag): their code can't split, so every example would ride along inlined. ESLint holds `apps/web/src/export`, `apps/vscode/src`, `apps/cli/src` and `apps/element/src` to it (`eslint.config.js`). Only the web app lists the examples.
- **The two plugin lists stay alike**: same names, same order, same `files` (`plugins.spec.ts`).
- **A plugin never imports this package** (`eslint.config.js`): it depends on core and the viewer alone.
- **A plugin's views and icons match its core half** (`plugins.spec.ts`): each view named in the core half has a component, each icon a file type names has an icon.

## Testing

- `plugins.spec.ts` (node): the two lists, views and icons, the examples' keys, and that the hints schema explains every format and view it offers.
- `accessibility.svelte.spec.ts` (browser): axe over every example, the app's and the plugins', rendered as a host renders them in light and dark, then the states a reader's action opens (menus, dialogs, the search, the outline). It lives here because it needs the plugins installed. `KNOWN` lists violations left open on purpose, and the spec fails when one stops happening. It builds its pages with `table-testing.ts` from the viewer (`heading`, `rightClick`, `show`, `renderOnce`): each example and each state is rendered once, audited in light, then in dark by switching the page's `data-theme` in place.
- Run the node spec: `npx vitest run --project shipped`.
- Run the accessibility spec: `npx vitest run --project browser packages/shipped` (one Chromium at a time, see [../../AGENTS.md](../../AGENTS.md)).
