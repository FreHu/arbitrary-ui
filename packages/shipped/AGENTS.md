# packages/shipped

- Entry points for hosts: `@arbitrary-ui/shipped/install` (`install-core` without viewer), `@arbitrary-ui/shipped/layout.css`, and `src/aui-schema.ts` (used by `scripts/aui-schema.ts`).
- `src/preview-page.css`: the stylesheet of the viewer's preview page (VS Code, Orca), over `layout.css`. `doc-shown.spec.ts` tests what that page reads, a workbook among it.
- Adding/removing a shipped plugin: update all 5 places listed in [docs/plugins.md](../../docs/plugins.md).
- **No `@arbitrary-ui/shipped/examples` in single-file or library-less hosts** (`apps/web/src/export`, `apps/vscode/src`, `apps/cli/src`, `apps/element/src`, enforced by `eslint.config.js`): only the web app lists examples.
- `plugins.spec.ts` enforces that `src/plugins.ts` and `src/core.ts` stay in sync and that every core view/icon has a viewer component/icon.
- The axe specs live here (they need all plugins installed): `accessibility-examples-*.svelte.spec.ts`, `accessibility.svelte.spec.ts`, sharing `accessibility-testing.ts`. Its `KNOWN` lists accepted violations and fails if one stops happening. `npm run test:a11y:themes` runs all themes (not in `npm test`).
- `math-example.svelte.spec.ts` lives here because plugin specs cannot import `@arbitrary-ui/examples`.
