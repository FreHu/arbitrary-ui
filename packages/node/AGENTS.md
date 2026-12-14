# packages/node

Code only Node runs, shared by the command line (`apps/cli`) and the VS Code extension's host (`apps/vscode/src`, not its webview): files on disk.

## Rules here

- **Node only.** Nothing that runs in a page imports it: lint holds core, the viewer and the plugins to it. Code that a page could run too belongs in `core`.
- **No dependencies on the other packages** unless the code needs them: it is read by Node programs that bundle it whole.

## Where things are

- `src/write-in-place.ts`: changes a few characters of a large UTF-8 file where they are on disk, a chunk at a time, never reading the file into memory. Used for files past VS Code's 50 MB limit and by `arbitrary-ui set`.

## Testing

- Node specs beside the code: `npx vitest run --project node`.
