# apps/web

The SvelteKit app that is the web host: the landing page (`/`), the business page (`/business`) and the app itself (`/app`). It is built to plain static files by `adapter-static`; there is no server. Nothing imports it. Its other output is the renderer an exported page carries (`src/export/`), written into `static/export/`.

The front door is `src/routes/app/+page.svelte`: the whole app's state and layout live there. `src/web/` holds what only this app needs; the viewer itself comes from `packages/viewer`. Running and building: [docs/development.md](../../docs/development.md) ("The web app's parts").

## Where things are

**The app page (`src/routes/app/`)**

- The open file and its copy on disk (saving, reading it again when it changes, a conflict with unsaved edits, a file gone): `file-on-disk.svelte.ts` (`FileOnDisk`).
- The main area's panes, stacking and sizes: `pane-layout.ts` (types, defaults, what a browser kept); `keep-layout.svelte.ts` saves a change once the reader makes it; the header's controls for them `LayoutMenu.svelte`.
- What the address names (example, folder file, layout) and how it is read and written: `address.ts`.
- The home page, where the app opens: the examples, Open files…, Open folder and every file and folder the reader opened, as big icons. It is a folder listing like any other (`Folders` in `folders.svelte.ts`, which also shows the examples and the folders opened as tables, a file clicked beside the table, files opened together and the path above it; `folder-view.ts` holds what a table's links and rows do); a folder's own themes join the display settings' theme picker (`ownThemes`).
- A pane with nothing in it yet, saying what will be there (a large badge, the explanation under it): `EmptyPane.svelte`.
- Strips above the preview: `Banner.svelte` (the shared strip), `LinkedFileBar.svelte`, `ExampleChangedBar.svelte`, `SchemaMadeBar.svelte`, `EncodingNotice.svelte`.
- The editor's tabs (data, hints, CSS, labels, schema): `EditorTabs.svelte`; read-only shared labels: `SharedLabels.svelte`.
- Export: `ExportMenu.svelte` (the button, the ways to export and the one picked last), its menu `ExportChoices.svelte`; the page does the exporting.

**Opened files and folders (`src/web/workspace/`)**

- Remembered files and folders (IndexedDB handles): `store.ts`, through `src/web/idb.ts` (`inStore`: one store, opened for each use), which the freeze recorder's `debug/freeze-store.ts` uses too.
- Reading a folder and the text beside a file: `folder.ts`; the folder tree and its search: `tree.ts`.
- The state of what is open, access prompts, saving, sidecars: `workspace.svelte.ts` (`Workspace`).
- Drag and drop: `drop.ts`. Following a file that something else writes: `follow.ts`.
- `fs-access.d.ts`: File System Access types the DOM lib lacks.

**Editor (`src/web/editor/`)**

- Monaco setup, workers, and the hints schema's validation: `monaco.ts`; the component: `MonacoEditor.svelte`.
- Which languages Monaco ships: `languages.ts`; the hints tab's model address: `uris.ts` (apart from `monaco.ts` so the page can name it without loading Monaco).

**Other app parts**

- The status bar's version and **What's new**: `src/web/changelog/` (reads `CHANGELOG.md`).
- The freeze recorder (breadcrumbs and heartbeat in the page, record kept by the worker, reported on the next load): `src/web/debug/`. The dev server's sink for the report is `scripts/freeze-sink.ts` (repository root).
- Offline copy: `src/service-worker/index.ts` caches the app (`/app`, bundled code, static files) per build.

**Site pages (`src/routes/`)**

- Landing page: `+page.svelte`, with `Demo.svelte` (live viewer demos) and `live-log.ts` (the made-up growing log); `json-tokens.ts` colours JSON in it.
- Business page: `business/+page.svelte`. Shared parts: `SiteHeader.svelte`, `SiteFooter.svelte`, `PageMeta.svelte` (title and previews), `Prose.svelte`, `ContactLink.svelte`, `site.css`.
- Which pages search engines should find: `site.ts` (`publicPages`, read by `routes/sitemap.xml/+server.ts`; `routes/robots.txt/+server.ts` is the robots file). A page is public when its `+page.ts` sets both `ssr` and `prerender`.
- Page-wide setup: `+layout.ts` (turns server rendering off, installs the shipped plugins), `+layout.svelte` (stylesheets).

**Build and head**

- What the page may load: `src/csp.ts` (applied by `vite.config.ts` as hashes).
- Static files: `static/` (icons, manifest, `og.png`, `theme.js`). `theme.js` runs from `src/app.html` before first paint to set light or dark.
- The exported page's renderer: `src/export/main.ts` (entry), `export.css`, built by `vite.export.config.ts`; `download.ts` fetches the built files and saves a page; `runtime-files.ts` names them for the build, the app and the size check. `static/export/` is a build output and is gitignored.
- `vite.config.ts`: plugins (licences, freeze sink, slim Monaco, icons), the CSP, port 5317.

## Rules here

- Everything under `src/web/workspace/` reads files with `settleAll` (`packages/core/src/input/settle.ts`), not `Promise.all`: one file gone since it was listed must not sink the rest (`eslint.config.js`).
- `src/export/` must not import `@arbitrary-ui/shipped/examples`: the exported page is a single-file build and would carry every example inlined (`eslint.config.js`).
- The CSP keeps every source local except images and sounds (`csp.spec.ts`); a new remote source fails it. Document the reason in [docs/security.md](../../docs/security.md).
- `ssr` is off for the whole app (`+layout.ts`); only a page that sets `ssr` and `prerender` in its own `+page.ts` is written out as HTML and listed as public. `/app` is prerendered as an empty shell only.
- `static/theme.js` is outside the build, so it can't import: it reads the same storage key as `DisplaySettings`, and `theme-script.svelte.spec.ts` holds the two together.
- The dev server's port 5317 is fixed: the extension and `scripts/lib/app.ts` look for it there (`dev-server.spec.ts`).
- Import this app's own `src/web/` code through `#web/...`; the route files import their neighbours relatively.
- `npm run dev` and `npm run build` build `static/export/` first; without it the download-as-page choice has nothing to inline.

## Testing

- Specs sit beside their code. `*.spec.ts` run in node (`--project web`); `*.svelte.spec.ts` render in Chromium (`--project browser`).
- `web/workspace/workspace.svelte.spec.ts` runs folder logic against the browser's private file system (OPFS), which hands out the same handles as a picked folder, so no picker is needed.
- `routes/app/page.svelte.spec.ts` renders the whole app page: one document replacing another leaves nothing of it behind. The browser specs run without SvelteKit, so `src/kit-testing/` stands in for `$app/navigation`, `$app/paths` and `$app/state` (aliased in `vitest.config.ts`); `goto` writes to the frame's history.
- `web/workspace/test-plugin.ts` is a made-up plugin (`decks`: `.deck` files with a `.notes` companion, several opened as one list) for specs of the app's plumbing, independent of the plugins a build ships.
- `export/bundle.spec.ts` shells out to `git check-ignore` to confirm the export bundle is ignored.

```sh
npx vitest run --project web && npx vitest run --project browser apps/web
```

Run from `product/`. The browser run takes the lock described in `arbitrary-ui/AGENTS.md` when several agents share the checkout. Types: `npm run check` (svelte-check over the app and the packages); the service worker has its own `src/service-worker/tsconfig.json`.
