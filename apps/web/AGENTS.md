# apps/web

SvelteKit app = the web host: landing page (`/`), business page (`/business`), the app (`/app`).

- built to plain static files by `adapter-static`. no server. nothing imports it.
- other output: renderer an exported page carries (`src/export/`) -> written into `static/export/`.

front door: `src/routes/app/+page.svelte` - whole app's state + layout live there.
`src/web/` = what only this app needs. viewer itself from `packages/viewer`.
running + building: [docs/development.md](../../docs/development.md).

## Where things are

**App page (`src/routes/app/`)**

- what the editor's text reads as (value, format, error, duplicate keys, CSV problems, a file too complex to read): `parsed-text.svelte.ts` (`ParsedText`).
- following a relative link in the open document (open the file, or say why not, offering to make a missing one): `followLink` in `follow-link.ts`.
- what files opened or dropped together show (one as itself, several compared, aui files + schema applied, the folders' `aui.json` above them too): `filesToShow` in `files-to-show.ts`.
- what belongs to the document shown (files it came from, its example, what to say about it, its names): `shown-doc.svelte.ts` (`ShownDoc`). `forget()` puts back every field when something else opens: a new field goes into its `BLANK`.
- open file + its copy on disk (save, re-read on change, conflict with unsaved edits, file gone): `file-on-disk.svelte.ts` (`FileOnDisk`).
- main area's panes, stacking, sizes: `pane-layout.ts` (types, defaults, what a browser kept). `keep-layout.svelte.ts` saves a change once the reader makes it. header controls: `LayoutMenu.svelte`.
- what a visit opens first (a linked example, file or folder, the home page, the last file again): `visitStart` in `visit-start.ts`; the page runs it.
- what the address names (Files' folder while it shows, the document while a pane shows it - an example or a folder's file -, the layout, the value last jumped to as `at`) + reading/writing it: `address.ts`. keeping it in step with what shows, and Back + Forward: `syncAddress` in `address-sync.svelte.ts`.
- a jump (Alt+click, an outline or diagram click, a problem strip's place): never replaces the pane it came from (`withJumpTarget` in `pane-layout.ts`). each is a history entry: `jumped` on the page asks `syncAddress`'s `jump`, which keeps where you were (`ViewState`: panes, preview scroll, editor selection) in the entry you left - Back puts it back. jumps in a row from one pane share one entry. find steps through matches without entries. a link's file whose folder can't be read yet, until it opens or something else shows: `WaitingLink` in `waiting-link.svelte.ts`, its banner `LinkedFileBar.svelte`.
- the Files pane (`files`, a pane kind like the preview): browses folders - the home page, the examples, a folder opened - as a table, tree or icons. `FilesPane.svelte`: the folder's banners, toolbar, its rows in the viewer's `Preview`, Backspace up.
  - a file clicked there opens as the document, in the preview beside Files (Shift: in Files' place, `documentInFilesPlace`); the folder stays. on a phone (narrow) the two take turns in one pane. which pane comes into view: `withFiles`, `withDocument` in `pane-layout.ts`.
  - `Folders` in `folders.svelte.ts` holds what Files shows: the folder on show and its listing (rows, options, name), files opened together, the path to each (`trail` for Files, `docTrail` for the document).
    - listing = folder's rows shown as a value, never editor text. reader's sorts, groups, columns kept per folder in localStorage (`keepEdits`), never written into the folder.
  - what each kind of folder is + does (name, rows, options, commands, opening a file, address): `folder-kinds.ts` (`FolderKind`; opened folder, examples), home page's in `home.ts`.
  - `folder-view.ts`: what a folder's rows do (commands on a row, on rows picked together).
  - the table's toolbar (how it shows, what its files make together, New file, New folder): `FolderTools.svelte`.
  - the path in the top bar (folders above what shows, else its name): `HeaderName.svelte`; the top bar names the open document while a pane shows one, else Files' folder (`headerTrail`); Files then shows its own path above its table (`FilesPane` `ownPath`). the editor cursor's place beside it: `CursorPlace.svelte`. their small text, shown where the bar has room: `top-bar.css`.
- home page (where app opens, in Files): every opened folder/file as big icons, folders first; then the app's own tiles (Open folder, Open files…, Examples, Settings) on a line of their own (`isHomeTile`, the viewer's `actionTiles`). no picking here or in the examples: their kinds give no `picked`, so the tiles have no Select items.
  - settings page: `SettingsPage.svelte` (the viewer's `DisplaySettingsFields`), shown over the main area while `Folders.settingsOpen`; anything shown closes it. the address names it `?settings`, so Back leaves it. the top bar's sliders button opens it too.
  - asking before a delete, in the app's own dialog: `askToDelete` in `ask-delete.svelte.ts`, shown by `DeleteDialog.svelte`; renaming in place: `renameEdit` in `file-actions.ts`.
  - folder's own themes join display settings' theme picker (`ownThemes`).
- strips above preview: `Banner.svelte` (shared strip; lays out its words + buttons itself, through its `actions` snippet and `centered`), `LinkedFileBar.svelte`, `ExampleChangedBar.svelte`, `SchemaMadeBar.svelte` (where the schema went: `schema-went.ts`), `EncodingNotice.svelte`, `RestoringBanner.svelte` (last visit coming back), `DiskNotices.svelte` (open file changed, gone or unreadable on disk), `SkippedFiles.svelte`, `SidecarProblems.svelte` (errors in the aui file, its folders' `aui.json`, other files beside the data).
- editor tabs (data, aui file, CSS, schema): `EditorTabs.svelte`. the aui file's tab with its options reference: `AuiPane.svelte` (the value under the cursor bolded: `option-reference.ts`). what an empty aui file or CSS tab shows (what it is for, first options naming the data's own fields, a click puts one in): `EditorIntro.svelte`, the options from `editor-starters.ts`.
- export: `ExportMenu.svelte` (button, ways to export, last pick), menu `ExportChoices.svelte`, the ways in `export-as.ts` (also which ways a document allows, the page when the last pick is not one: `exportAllowed`, `exportNext`). the exporting itself: `Exporting` in `exporting.svelte.ts`, handed what shows by the page.

**Opened files + folders (`src/web/workspace/`)**

- remembered files/folders (IndexedDB handles): `store.ts`, via `src/web/idb.ts` (`inStore`: one store, opened per use) - freeze recorder's `debug/freeze-store.ts` uses it too.
- reading a folder (one level, or a walk below it that skips `.git` + what `.gitignore` names, `gitignore.ts`) + text beside a file: `folder.ts`. what is listed so far of a folder, merged a level at a time: `levels.ts`. a folder's files as table rows (details, tree, icons): `listing.ts`.
- state of what's open, access prompts, saving, sidecars: `workspace.svelte.ts` (`Workspace`). a file the data names, through core's `readInFolder`: `fileBeside` (from the open file), `fileFrom` (from a folder table).
- drag + drop: `drop.ts` (a dropped folder read as entries skips `.git`, `node_modules` + what its `.gitignore` files name).
- the file an example's data names, from the files shipped beside it: `src/web/example-files.ts` (`exampleFile`). following a file something else writes: `follow.ts`.
- files the system opens with the installed app (Open with): `file_handlers` in `static/manifest.webmanifest` (held by `src/manifest.spec.ts` to what the app opens), taken from `window.launchQueue` by the app page's `openLaunched`, then as files picked (`Workspace.addFiles`).
- `fs-access.d.ts`: File System Access types the DOM lib lacks.

**Editor (`src/web/editor/`)**

- CodeMirror 6. component: `CodeEditor.svelte` (editors with one `share` key edit one text, each with its own undo).
  - what every editor has, languages, colors from the page's roles: `codemirror.ts`. languages it colors: `languages.ts`. a CSV colored by column, delimiter guessed as core's parser guesses it: `csv-language.ts`.
  - JSON problems, aui-schema completion + hovers, formatting: `json-service.ts` (`vscode-json-languageservice` on the page, no fetching). aui file tab's address: `uris.ts`.
  - document over ~1 MB or with a line over 20,000 characters -> plain text, no checks, no bracket matching - coloring + checking parse it whole on the page (20 MB: 1.2 s + 0.3 s), matching scans a long line whole on each keystroke (20 MB: 118 ms).
  - formats JSON only: the CSS tab has no Format button.
  - the page's help (`suggest`, `marks`, `explain` props; `pageHelp` in `codemirror.ts`): made in `routes/app/editor-help.ts` - the data's keys offered in the aui file + CSS, problems the page found (duplicate keys, CSV rows, Preview's schema errors via `onschemaerrors`) marked in the data, what a value reads as on hover. marks only show in the text they were found in (`ParsedText.readFrom`).

**Other app parts**

- status bar (find box, its list of matches above, the button filling the window with the pane last worked in - the page's `filled`, `shownPanes` over `arranged`; Esc restores -, plugins' items, the license badge): `routes/app/StatusBar.svelte`. the app's Previews hide their own (`maximizable={false}`). the page picks which find it drives: the folder's in Files, or the document's (`atFiles`).
- **What's new**: a home page tile (`HOME_TILES.whatsNew`, marked `new` while unseen) opens `src/web/changelog/ChangelogDialog.svelte`. `changelog-seen.spec.ts` is the Node spec of `ChangelogSeen`. `changelog.ts` reads `CHANGELOG.md`'s released versions (`release.ts` cuts them with the same module); `changelog-seen.svelte.ts` keeps the last version a browser has shown in `localStorage`; first visit marks nothing new.
- opening a file from the dev server by the address (`?devfile=`), for automation the file picker shuts out: `routes/app/dev-files.ts`, served by `scripts/dev-files.ts` (repo root). dev only.
- freeze recorder (breadcrumbs + heartbeat in page, record kept by worker, reported next load): `src/web/debug/`. the banner reporting it + the recorder's start: `routes/app/FreezeReport.svelte`. dev server's sink for the report: `scripts/freeze-sink.ts` (repo root).
- a rejected promise nothing handled -> a toast: `src/web/say-unhandled.ts`.
- license: `src/web/license.svelte.ts` (`License`: key from the settings or `license-key.txt` beside a self-hosted copy, its check). the badge in the status bar, the key field on `routes/app/SettingsPage.svelte`, the notice for bigger companies once at the top (`routes/app/LicenseNotice.svelte`). the licensee goes into the viewer's settings, so exports credit it.
- offline copy: `src/service-worker/index.ts` caches app (`/app`, bundled code, static files) per build.

**Site pages (`src/routes/`)**

- the site's pages show data through the `<arbitrary-ui>` tag, never the viewer: `TagView.svelte` (one tag, its props set as its properties + attributes), `tag.ts` (loads the tag's script once from `static/embed/`, which `build:tag` writes; its themes). the viewer's code then loads only in `/app`.
- landing: `+page.svelte` + `Demo.svelte` (live demos in the tag, a theme picker over the tag's themes; examples read as written, the tag parses them) + `live-log.ts` (made-up growing log). `FileBar.svelte`: the bar over a live viewer, its file name, Open this in the app (for an example) and Show the file; `CrossFade.svelte` fades between that page and the file; `CodeText.svelte` colors a file by its language. `json-tokens.ts` colors its JSON. `AuiDiff.svelte`: the aui file before + after, side by side, under the AI section's last answer (one word changed). its preview image: `scripts/og-image.ts` (repo root).
  - the descent: `FileHouse.svelte` (opening drawing), `Descent.svelte` (one record down five circles of a mangled export, the fifth an email with a Markdown note holding only the cut export, where the stairs give way), `CirclesNote.svelte` (the tag reading that note, the cut export decoded into cards, before the slogan), `descent.ts` (computes each circle: real escaping, cut, base64, the note and its hints). paper + ink colors: `house.css`, imported by the landing page alone.
- business: `business/+page.svelte`. shared: `SiteHeader.svelte` (with `ThemeToggle.svelte`: light or dark under the app's own key, `site-theme.ts`), `SiteFooter.svelte`, `PageMeta.svelte` (title + previews), `Prose.svelte`, `ContactLink.svelte`, `site.css`.
- pages search engines should find: `site.ts` (`publicPages`, read by `routes/sitemap.xml/+server.ts`). robots file: `routes/robots.txt/+server.ts`. page is public only when its `+page.ts` sets both `ssr` + `prerender`.
- page-wide setup: `+layout.ts` (server rendering off), `+layout.svelte` (stylesheets). the app's own: `app/+layout.ts` installs the shipped plugins.

**Build + head**

- what the page may load: `src/csp.ts` (applied by `vite.config.ts` as hashes).
- static files: `static/` (icons, manifest, `og.png`, `theme.js`). `theme.js` runs from `src/app.html` before first paint -> sets light/dark.
- exported page's renderer: `src/export/main.ts` (entry), `export.css`, built by `vite.export.config.ts`.
  - `download.ts` fetches built files + saves a page.
  - `runtime-files.ts` names them for the build, the app, the size check.
  - `static/export/` = build output, gitignored.
- `vite.config.ts`: plugins (licenses, freeze sink, icons), CSP, port 5317.

## Rules here

- `src/web/workspace/` reads files with `settleAll` (`packages/core/src/input/settle.ts`), never `Promise.all` - one file gone since listing must not sink the rest (`eslint.config.js`).
- `src/export/`: no import of `@arbitrary-ui/shipped/examples` - single-file build ([shipped's rule](../../packages/shipped/AGENTS.md#rules-here)).
- CSP keeps every source local except media (images, sounds, videos) (`csp.spec.ts`). new remote source fails it -> document the reason in [docs/security.md](../../docs/security.md).
- `ssr` off for whole app (`+layout.ts`). only a page setting `ssr` + `prerender` in its own `+page.ts` is written as HTML + listed public. `/app` prerendered as empty shell only.
- `static/theme.js` is outside the build -> can't import. reads same storage key as `DisplaySettings`; `theme-script.svelte.spec.ts` keeps the two in step.
- dev server port 5317 fixed - extension + `scripts/lib/app.ts` look for it there (`dev-server.spec.ts`).
- this app's `src/web/` code imported via `#web/...`. route files import neighbours relatively.
- `npm run dev` + `npm run build` build `static/export/` first - without it, download-as-page has nothing to inline.

## Testing

- run as [docs/testing.md](../../docs/testing.md) says: `--project web`, `--project browser apps/web`.
- `web/workspace/workspace.svelte.spec.ts`: folder logic against browser's private file system (OPFS) - same handles as a picked folder, no picker needed.
  - `web/workspace/opfs-testing.ts`: `freshFolder(name)` empties a folder there, `writeFile` + `writeFiles` (by path) fill it.
- `routes/app/page.svelte.spec.ts`: renders whole app page - one document replacing another leaves nothing behind.
- browser specs run without SvelteKit -> `src/kit-testing/` stands in for `$app/navigation`, `$app/paths`, `$app/state` (aliased in `vitest.config.ts`). `goto` writes to the frame's history.
- `web/workspace/test-plugin.ts`: made-up plugin (`decks`: `.deck` files + `.notes` companion, several opened as one list) for app plumbing specs, independent of shipped plugins.
- `export/bundle.spec.ts` shells out to `git check-ignore` to confirm export bundle is ignored.
- types: `npm run check` (svelte-check over app + packages). service worker has own `src/service-worker/tsconfig.json`.
