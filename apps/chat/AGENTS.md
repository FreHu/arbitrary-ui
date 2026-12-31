# apps/chat

The page an agent's chat shows a data file in (MCP Apps). `arbitrary-ui mcp` carries it, built in. [docs/chat.md](../../docs/chat.md) says what it does for the reader.

## Where things are

- `src/protocol.ts`: what the page and the server say to each other. The server is in `apps/cli`: `src/mcp.ts` (the tools) and `src/shown-files.ts` (files, parts, saves).
- `src/host.ts`: the chat app's side, JSON-RPC over `postMessage`.
- `src/chat-file.svelte.ts`: the file, the changes not saved, saving them, and going to a linked file and back. No DOM: its spec runs in Node over a fake chat app.
- `src/reader.ts`: reading through the chat app, by itself or with a tool. `src/named-files.svelte.ts`: the images and files the document names.
- `src/draft.ts`: the changes between two texts, one per value, and where they go in a newer text. `src/described.ts` words them. What they rename in the aui file is core's `waiting-renames.ts`, for the page, the server and VS Code alike.
- `src/Unsaved.svelte`: the start of the toolbar, with what isn't saved and what went wrong. `src/full-screen.svelte.ts` is behind its Maximize button.
- `page.ts`: puts the built script and stylesheet into one HTML text.

## Rules here

- **Ask the reader as little as possible.** A chat app may ask before each tool call, so changes are saved together, and the page reads through a resource, which none asks about. Claude Desktop serves a page no resource but those the tools name: there it reads through `read_shown_file`, only what it can't do without, and all of that with one call: the files a document names wait for a button.
- **What is asked says what happens.** The arguments of `save_shown_file` begin with the file and the changes in words, as Orca shows only the first lines. What changes in the aui file comes first among them. The server words all of it again and writes nothing where the description differs.
- **A save writes the changes into the file shown, and what keeps the view into aui files**: all of it, or nothing. For example, the options in the file's own aui file follow a rename (core's `waiting-renames.ts`). The page never sends a path: the server finds the aui file by the data file's name and reads it afresh. A file that changed since it was read is never overwritten unseen: the page takes in the new text first.
- **The toolbar's settings last as long as the frame.** Orca refuses a page in a chat any storage, so nothing outlives it.
- **A linked file is a view of its own** (`openLink` in `shown-files.ts`), with a viewer of its own: one keeps what was done in it. Going back shows the file as it was read, so it asks the reader nothing.
- **An answer may come late.** Orca gives up on a call after five minutes and leaves its question open: allowing it then still saves. The page looks for that (`#sent`).
- **The server may be gone and come back**, as a chat app stops an idle agent. A view is remembered on disk, and the page asks again until it is answered.
- **Nothing of the file goes to the agent but what the reader saved**, and of a file with masks only the lines, and that the aui file followed a rename. The file goes to the page in `_meta` or a page's own call, never in `content` or `structuredContent`.
- **The page stays under 3 MiB**, Orca's cap, script and stylesheet gzipped. That is why the bundled fonts and exifr are left out.
- **No workers**: chat apps forbid them. The viewer does the work on the page instead.
- **The body's height is the frame's**, up to a cap (`MAX_HEIGHT` in `host.ts`): past it the page scrolls inside, so its toolbar stays in sight. Nothing may take the window's height, or the frame grows without end.

## Testing

`npx vitest run --project chat`, and `--project cli` for the server. No spec runs the page in a real chat app. To try it, build the command (`npm run build:cli`) and add it to a chat app as `node <repo>/apps/cli/build/cli.mjs mcp`.
