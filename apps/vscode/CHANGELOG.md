# Changelog

## [0.1.0]

The first version, installed from a VSIX.

- **Open Preview to the Side** on a data file (JSON, JSONC, YAML, CSV, TSV, XML, logs, markdown, lyrics) opens one preview that follows the active file and updates on save.
- The value under the cursor comes into view in the preview; **Alt+click** in the preview selects the value in the editor.
- **Compare in Preview** on several files, or **Compare Folder in Preview** on a folder, combines them into one document.
- Hints, CSS, labels and a JSON Schema beside the data file apply to its preview. A schema's `$ref`s into other files are followed, within the workspace folder. A value that breaks the schema is flagged, and hovering it says what the schema expects. `*.hints.json` files get completion and checking.
- A new, unsaved editor (Ctrl+N) previews too, from the Command Palette, and its preview follows what's typed: there's nothing to save.
- Settings: `arbitraryUi.theme` (Plain, Paper, Nord, Outline, Terminal), `arbitraryUi.followCursor`, `arbitraryUi.saveViewAutomatically`, which **Always save** in the preview turns on, and `arbitraryUi.loadWebMedia`, which **Always load from the web** turns on.
- Images and sounds on the web load only when you agree, as in the web app: markdown offers to show its images, a sound asks before it plays.
- Works in untrusted and virtual workspaces.
- In English, Czech, Slovak and Ukrainian, as VS Code's display language: the commands, settings, messages and the preview.
