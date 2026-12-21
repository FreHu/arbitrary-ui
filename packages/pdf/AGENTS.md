# PDF plugin

- Only the header is read (`PDF_READS`): the frame reads the file again by itself, and a scan can be hundreds of megabytes.
- The blob is always typed `application/pdf` (`FileBeside`'s `type`): the frame shows a blob by its type, and an untyped one gets sniffed, so a `.pdf` holding HTML would run in the app's origin.
- The frame has no `sandbox` attribute: Chrome blocks its PDF viewer in any sandboxed frame.
- A frame that fails says nothing to the page, so `render/frames-here.ts` decides before framing: an opaque origin outside `file:` (a sandbox), `navigator.pdfViewerEnabled === false`, or a `securitypolicyviolation` for the frame.
- The value kind claims only an opened PDF's own document (`isPdfDocument`), never a `.pdf` path elsewhere in data.
- VS Code doesn't install this plugin (`apps/vscode/src/plugins.ts`): it shows PDFs in its own preview.
- Playwright's headless Chromium has no PDF viewer: browser specs check the frame's address, type and bytes, not the pages drawn.
