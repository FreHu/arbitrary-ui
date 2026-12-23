# apps/orca

Orca plugin: a sandboxed custom editor (`sandboxed-ui`) that shows a data file with the viewer. [docs/orca.md](../../docs/orca.md) says what it does for the reader, [docs/development.md](../../docs/development.md#orca-plugin) how to build, load and screenshot it.

## Where things are

- `src/main.ts`: the editor page. Takes Orca's document, theme, locale and editor font. Writes a value changed with Edit on as the whole new text (`orca.document.applyEdit`), then shows that text itself: Orca never sends an accepted edit back.
- `src/kept.ts`: the toolbar's picks in the plugin's storage, one entry read again before each write. Orca allows a plugin 120 messages in ten seconds, all its editors together: a new message for each editor opened counts against them.
- `src/whats-new.ts`: What's new after an update, kept in the plugin's storage; its setting sits in the toolbar's display settings. The changelog is packed into the editor's one file.
- `src/orca.css`: Orca's colors and font under the `--vscode-*` names the shared stylesheet reads.
- `plugin-source.json`: the source manifest. Each of its editors lists `pages`: one for text files, two for files read as bytes (`"contentKind": "bytes"`), the default for theirs and an option. `src/plugin-files.ts` expands them at build time into one editor and one HTML page per type, into `build/orca-plugin.json`. It isn't named `orca-plugin.json`, so Orca's directory finds only the built manifest.
- `README.md` and `assets/`: what Orca's directory shows for the plugin (its page's text, icon, cover and screenshots), copied into the build as they are. The manifest's `icon`, `cover` and `screenshots` name the images; `orca plugin validate` checks their sizes. Screenshots come from `orca plugin shot --width 1280 --height 800` on the examples. The cover and screenshots are 256-color palette PNGs, a third of their full-color size: the directory flags a large plugin for review, and the images are a third of the plugin. Shrink a new one the same way (sharp's `png({ palette: true })`, then `oxipng`).
- `plugin/`: the built plugin each release commits (`npm run release`), which Orca installs from the tag. Never edit it: the tag's checks fail when it differs from what the commit builds, or a text file of it holds a raw NUL character, which Orca's directory reads as binary (`node scripts/release.ts orca-check`).
- `orca-catalog.json` at the repository's root: points Orca's directory to `plugin/`, with each release's commit and content hash. `npm run release` writes it; don't edit it by hand.
- The preview page is shared with VS Code and DeepSeek Harness: `packages/viewer/src/preview-page/` (toolbar, kept settings, what a file shows) and `packages/shipped/src/preview-page.css`. A change there shows in each.

## Rules here

- **The page names the file's type, not Orca.** Orca gives a text editor no name and no `fileType`; an editor of bytes gets its suffix as `fileType`, which `main.ts` prefers. A type the viewer reads by name (markdown, YAML, TOML, CSV, XML, a plugin's text file) needs its own entry in `pages`.
- **Bytes open too** (Parquet, workbooks, sounds, GIF; seen in Orca 1.4.314). They are read only: `applyEdit` takes text. The editor installs every plugin (`@arbitrary-ui/shipped/install`). `vite.config.ts` still swaps exifr, which reads photos, for `src/no-exif.ts`, and chardet, which guesses a text's encoding, for `src/no-chardet.ts`: no suffix in `plugin-source.json` needs them. Adding a photo format (JPEG, HEIC) means dropping the exifr swap. A lazy `import()` keeps nothing out: the editor is one IIFE file, which inlines it.
- **Nothing beside the file.** The frame gets no path: no `readBeside`, no aui file, no embeds. `openLink` answers `noFolder`.
- **New access needs a new approval** in Orca: a capability, or a new file type. Say so when adding one.

## Testing

- `plugin-files.spec.ts` (node, `--project orca`): Orca's limits on editors and suffixes, and each page naming a suffix of its editor.
- `kept.spec.ts` (node): the settings over a fake storage, two tabs and refused reads among them.
- `whats-new.spec.ts` (node): What's new over a fake `storage.get` and `storage.set`, with the manifest's version and the changelog packed into the editor.
- The rendering is the viewer's specs' job. To see the editor in Orca: `orca plugin shot local.arbitrary-ui --editor <file>` after `orca plugin open`. The shot fails with "not on screen" when Orca shows the file in its own editor instead.
- An editor shot loads a fresh frame and captures its first paint. Markdown of 8 KiB or more draws later, after the viewer times it in a worker, so the shot shows only the toolbar. Open the file with `orca plugin open`, wait, and use `orca plugin shot --window` instead.
