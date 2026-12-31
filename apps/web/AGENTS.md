# apps/web

Static SvelteKit app (`adapter-static`): site pages (`/`, `/business`, `/privacy`), the app (`/app`), and the exported-page renderer (`src/export/` → `static/export/`).

## Rules here

- Import `src/web/` via `#web/...`; route files import neighbors relatively.
- A first visit opens on Files, a file adds the preview, and the text editor is a pane the reader adds: the app leads with the reader's files and gives the view the room.
- `ssr` is off globally (`+layout.ts`); a site page is public/indexed (`sitemap.xml`) only when its own `+page.ts` sets both `ssr` and `prerender`. `/app` prerenders as an empty shell only.
- `static/color-scheme.js` runs outside the build before first paint — it cannot import modules and must stay in sync with `DisplaySettings`'s storage key (`color-scheme-script.svelte.spec.ts`).
- `npm run dev` and `npm run build` build `static/export/` (`build:export`) and `static/embed/` (`build:tag`) first.
- `CodeEditor.svelte` drops to plain text (no syntax highlighting, checks, or bracket matching) for documents over ~1 MB or lines over 20,000 chars.
- Which panes show is `MainArea`'s (`main-area.svelte.ts`): the page calls a verb (`showDocument`, `toggle`, `jumpTo`) and reads `shown`. A phone, a window filled by one pane and what is kept between visits are answered there, never in `+page.svelte`. A new verb adds a row to `VERBS` in `main-area.spec.ts`.
- What belongs to one document (its text, the files beside it, where it came from) is a field of `ShownDoc` (`shown-doc.svelte.ts`). `OpenDocument` (`open-document.svelte.ts`) builds a new one on every open, so a new field starts empty for each document. A new way to open a document is a method there, not code in `+page.svelte`.
- Whatever takes the shown document's place asks first where `#unsaved` says so, through `#mayLeave` (`open-document.svelte.ts`): the file's changes, and text in a field still open, which is written before the question. The browser's own question (`onbeforeunload`) goes by the same two.
- What the reader writes on a document beyond its data (options, CSS, schema, choices in the view) is a field of `Written` (`shown-doc.svelte.ts`), handed on whole wherever the document shows again. Never list its fields to copy them. Only the answers on images from the web end with the visit, as a yes given once must not load images later, unasked, and so do the renames. What a single file has in no file beside it yet is kept for the visit (`#onFiles`). `OpenDocument` decides where each goes and writes it: beside the file, into the rules file, with an example, or into page storage for the next visit (`kept-text.ts`).
- A column or block renamed in the data reaches the options through `ShownDoc.settle` alone: with the save of a file on disk, at once for a text the app keeps itself. `written.aui` is the aui file as its tab holds it; what shows, exports or compares goes by `auiNow` or `auiFor(text)`.
- The open file, the files beside it and the folders' themes are followed as saved on disk (`file-on-disk.svelte.ts`, about once a second). A new file read beside the data goes through `reader` (`src/web/workspace/folder.ts`), which remembers it for the next check.
- Every write beside the data goes through `rewrite` (`src/web/workspace/folder.ts`), which reads the file again first: another program may have written there since.
- Service worker (`src/service-worker/`) has its own `tsconfig.json`.
- `static/hero/`, `static/phone/`, `static/chat/` and `static/og.png` are written by scripts (`npm run hero-frames`, `npm run phone-pictures`, `npm run chat-picture`, `scripts/og-image.ts`), not by hand: docs/development.md, "The site's pictures".

## Testing

- `web/workspace/workspace.svelte.spec.ts` runs against OPFS via `web/workspace/opfs-testing.ts` (`freshFolder`, `writeFile`, `writeFiles`) and a fake `decks` plugin (`web/workspace/test-plugin.ts`).
- A spec that exports mocks the viewer's `export/download.ts` with `export/download-testing.ts` (`vi.mock('@arbitrary-ui/viewer/export/download', () => import('@arbitrary-ui/viewer/export/download-testing'))`), which saves nothing and keeps each page in `exported`.
- `routes/app/open-document.svelte.spec.ts` opens every way in after a document that set every field, against OPFS: a new way to open a document adds a row to its `WAYS`, a new way to show the same one again a row to `AGAIN`. A field added to `Written` fails its types until `WRITE` sets it.
- Browser specs run without SvelteKit; `src/kit-testing/` stubs `$app/navigation`, `$app/paths`, and `$app/state` (aliased in `vitest.config.ts`). `page.state` comes late there, as in SvelteKit: in a `popstate` listener it is still the state of the entry left.
- `export/bundle.spec.ts` shells out to `git check-ignore` to verify `static/export/` stays gitignored.
