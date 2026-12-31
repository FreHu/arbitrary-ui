# apps/dsh

DeepSeek Harness plugin (`dsh-arbitrary-ui`). [docs/dsh.md](../../docs/dsh.md) says what it does for the reader; [docs/development.md](../../docs/development.md#deepseek-harness-plugin) says how to build and load it.

## Where things are

- `src/client.ts`: registers document previews, Better Sidebar's viewer and actions, and the plugin's own page type; creates the Host RPC services. `src/kept.ts`: the toolbar's picks in the page's storage, an entry per setting, read afresh as other windows write them.
- `src/document-viewer.ts`: one shadow root per file, the shared toolbar, Edit, Save view, rename, Read all and light/dark scheme.
- `src/loader.ts`: reads files through `workspaceFiles`, calls the Host for the files beside them, and hands both to `docShown`; `src/services.ts` is the viewer's service interface; `src/links.ts` follows links (core's `followPlace`); `src/resolved.ts` is what the Host answers for a file the document shows.
- Export: `document-viewer.ts` gives the toolbar the page's code and `folderBeside` (`services.ts`). The page's own download saves the file. `src/masked-exports.spec.ts` runs both halves over files on disk.
- `src/watch.ts`: follows the data file, and the files beside it (`besidePaths` in `loader.ts`), as they change on disk. A change beside the data reads only those files again.
- `src/host-files.ts`: file reads, path confinement, sidecar and schema resolution, links, and versioned writes. `src/host.ts`: the owner-only Connection RPC channel (`/arbitrary-ui`). `src/file-types.ts`: definitions taken from the registry.
- `vite.config.ts` builds `build/client.js` as one file loaded by `window.__ModuleLoader__`; `vite.host.config.ts` builds the Node ESM Host bundle `build/index.js`; `scripts/package-files.ts` copies the root `LICENSE.md` and `THIRD-PARTY-NOTICES.txt`; `cordis.patch.yml` inserts the plugin row; `locale/en.json`, `docs/DETAIL.md` and `icon.svg` are the package's display metadata.
- The preview page is shared with VS Code and Orca: `packages/viewer/src/preview-page/` (toolbar, kept settings, what a file shows). `apps/element/src/styles.ts` supplies `sheetOf` for the shadow-root stylesheet.

## Rules here

- **The Host RPC is owner-only and confined.** Every resolved path for a read, listing or write stays within the Session's workspace, or within the data file's folder when a file opens outside the workspace. A file opened through a link or linked folder is treated as outside, within its own folder; links written in a document stay refused. A path segment with a colon is refused on Windows. Writes carry the version the viewer read and use `replaceIfVersion` or `createIfAbsent`; a stale or missing version fails with `arbitrary-ui/stale` and touches nothing. `writeAui` checks every target's version before the first write and returns the versions it did write when a later write fails; a queued aui write times out after 30 seconds with a message. A timed-out rename reloads the aui file and keeps the rename when it already holds the new name. A Windows replace refusal (1175) waits 50 ms, retries once, then reports plain words. Writes for a conversation that isn't running are refused with a message to resume it.
- **Text is read whole and kept exact.** `workspaceFiles.readBytes` and `ctx.fs.readBytes` read complete files, up to DeepSeek Harness's 32 MiB limit; a larger file is refused with a message, never cut. Decoding is strict UTF-8 (`src/text.ts`) with `ignoreBOM: true`, so a second mark stays in the text. A byte order mark is taken off the text and written back from the file being replaced. Only a document with `whole: true` may be written, checked in `writeText` and for aui files too. `writeText` puts the `TextChange` into the text it holds now with `changedText` and writes nothing without a certain place. A slow text write that returns after another version is shown reads the file again; `show` compares the files beside the data too.
- **Pictures in markdown get their media type.** `blobOf` sets the Blob type, including `image/svg+xml`; SVG images are shown through an image, where scripts don't run.
- **The viewer mounts directly**, not through the `<arbitrary-ui>` tag. As a host built in this repository, it shows its file through `PreviewPage` (`packages/viewer/src/preview-page/page.ts`): no brand options and no credit line.
- **File types come from the registry**, not a second hard-coded list. Data and audio files default to Arbitrary UI; markdown, pictures, video and PDF keep DeepSeek Harness's default preview and offer Arbitrary UI in the viewer menu.
- **The client is one bundle.** No new dependency without asking. Do not add client chunks or assets to the Host bundle. The one exception is the exported page's code, in `build/export` (`npm run build:page`), which the Host's `runtime` method reads, as the asset route serves only images and fonts; the Host half imports only Node and the small core helpers it needs.
- **The version is the release version.** `apps/dsh/package.json` is in `VERSION_FILES`, and every release packs `dsh-arbitrary-ui-<version>.tgz`.
- **Public files** (README, DETAIL, locale, docs, package comments) use short sentences and name no local machine paths.

## Testing

- Node specs: `npx vitest run --project dsh apps/dsh/src` covers the manifest, registry file types, and Host file operations and RPC. `src/host-files.spec.ts` runs against a fake filesystem.
- Smoke test in a real DSH profile: build, pack, install the tarball with `dsh plugin --profile <profile> add`, start `dsh web`, then open a file from the workspace sidebar. There is no browser spec here; the viewer's own specs cover rendering.
