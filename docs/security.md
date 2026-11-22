# Security and privacy

For anyone who wants to know what Arbitrary UI can read and what leaves their machine before trusting it with their data. Everything here is what the code does; each claim names the file that does it, and most are held by a test that fails the build if they stop being true.

Arbitrary UI turns data files into readable pages. It comes as a web app, a VS Code extension and a Chromium browser extension.

## In short

- **The data never leaves the machine.** There is no backend and no account. The web app is static files; once loaded, it reads files through the browser and renders them in the page. Its Content Security Policy forbids the page to fetch from, or post a form to, any other origin.
- **Nothing is fetched because a file was opened.** Images and sounds the data links to on the web, and images the file's CSS names there, load only when the reader asks, or after the reader turned that on. It is off by default. Fonts never load from the web: the policy allows only the app's own and `data:` ones.
- **Each host asks for little, and only when the person acts:** a file or folder they pick in the web app; the file in the editor in VS Code; in the browser extension, no site at install, a tab only when its button is clicked, and a site only when the person grants it.
- **The hosting provider sees what any website's host sees:** requests for the app's files, with IP address and browser. Never the data. A company that minds hosts the static files itself.
- **Every build lists what it ships:** third-party notices, a CycloneDX SBOM, and the licence. A dependency under a licence not on the allowlist fails the build.

| Host                | What it can read                                            | What it asks the browser or editor for                                  | Network                                                            |
| ------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Web app             | Files and folders the person picks                          | File System Access, per file or folder; optionally install              | Its own files from its host; web images and sounds only when asked |
| VS Code extension   | The data shown, and the files beside it that describe it    | Nothing: VS Code has no extension permissions                           | Web images and sounds only when asked                              |
| Browser extension   | Responses a page loads, on a tab or site the person allowed | Side panel, session storage, scripting, the clicked tab; sites optional | None of its own                                                    |
| DevTools-only build | DevTools' network log, while DevTools is open               | Nothing                                                                 | None of its own                                                    |

## No data leaves the machine

### The web app's Content Security Policy

The page carries a Content Security Policy (CSP: the browser's list of where a page may load from or send to), so "nothing leaves the browser" is enforced by the browser, not only promised by the code. It is defined in [`apps/web/src/csp.ts`](../apps/web/src/csp.ts), written into the page as a `<meta>` tag at build time, and sent again as an HTTP header by the hosted site (`scripts/write-headers.ts`, which adds `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`).

| Directive              | Allows                                     | Why                                                                                                                |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `connect-src`          | `'self'`, `data:`, `blob:`                 | Fetches and XHR, the way a page sends data anywhere: only to its own origin and local data                         |
| `script-src`           | `'self'` and the build's own inline hashes | No script from anywhere else                                                                                       |
| `form-action`          | `'none'`                                   | No form posts anywhere                                                                                             |
| `default-src`          | `'self'`                                   | Everything not listed falls back to the page's own origin                                                          |
| `object-src`           | `'none'`                                   | No plugins                                                                                                         |
| `style-src`            | `'self'`, `'unsafe-inline'`                | The framework, the editor and the reader's own CSS write inline styles                                             |
| `font-src`             | `'self'`, `data:`                          | Fonts ship with the app                                                                                            |
| `worker-src`           | `'self'`, `blob:`                          | Background work (search, schema checks, a song's quality check, timing a markdown file's reading) in local workers |
| `img-src`, `media-src` | `'self'`, `data:`, `blob:`, `https:`       | See below                                                                                                          |

[`csp.spec.ts`](../apps/web/src/csp.spec.ts) fails the build if any directive other than `img-src` and `media-src` names a source beyond the page's own origin and local data, or if `connect-src` changes.

`'self'` is the origin the app is served from. The app's code sends nothing there: its only requests to its own origin are for its own files (the service worker, and the export renderer). The CSP alone would not stop a changed version of the app from sending data to its own host, which is one more reason a company that minds hosts it itself ([below](#what-the-hosting-provider-sees)).

### Why images and sounds may come from `https:`

Data often links to images and sounds by URL: a product photo, a text-to-speech result. Only the browser can load those, so `img-src` and `media-src` allow `https:`. Loading one tells its site that someone opened the file (IP address, browser, time), so the viewer never loads one by itself:

- By default a web image shows as its link, and a web sound asks in a dialog, naming the site, before it plays ("once", "always" or "no"). Markdown says how many images from the web it holds and offers to show them on that page or always; until then an image inside a link is its alt text in that link.
- **Load media from URLs in opened files**, in the display settings (in VS Code the `arbitraryUi.loadWebMedia` setting), loads them without asking. It is off by default, is the reader's own setting, and a document can't turn it on ([`web-media.ts`](../packages/viewer/src/render/web-media.ts)).
- Images inside the data (base64, `data:` URIs) and files the data names within the folder the person opened are read locally and always show.

An image request carries no data from the file beyond the URL the file already contains, and `connect-src` keeps scripts from reading the response.

CSS that comes with a file (`orders.css` beside it, a `name.theme.css` in its folder, the command line's `--css` and `--theme`, the CSS a page gives the `<arbitrary-ui>` tag) follows the same rule, since the policy can't tell its requests from ones the reader agreed to. Until the reader turns on loading from the web, the viewer reads the CSS through the browser's own parser and takes out every address on another site, wherever it stands: `url()`, `image-set()`, `@import`, `@font-face` sources, a custom property's value, inside `@media`, `@supports`, `@layer` or `@container`, written with escapes (`u\72l(`) or without a scheme (`//cdn.example.com/…`). The rest of the CSS applies. Relative paths, `data:` and `blob:` addresses stay. Once the setting is on, the CSS applies as written, but for its fonts: `font-src` still refuses a font from the web, so only `data:` fonts and the machine's own reach the page ([`web-css.ts`](../packages/viewer/src/render/web-css.ts)). Markdown's offer to show its images counts only the images in the text; the CSS's wait for the setting, which the offer's **Always** turns on.

### HTML inside markdown

A markdown file (or a markdown field) may hold HTML of its own, as READMEs do: `<details>`, `<kbd>`, `<sub>`, `<picture>`, `<img width>`. The viewer shows that subset and removes the rest with DOMPurify ([`safe-html.ts`](../packages/viewer/src/render/safe-html.ts)), an allowlist of tags and attributes:

- Nothing that runs: no `<script>`, no `on…` attributes, no `javascript:` links. Links open in a new tab with no referrer.
- Nothing that restyles the page: no `style`, no `<style>`, no class but the viewer's own markdown classes, no `id` but the ones the viewer gives footnotes, so the text can't take the page's.
- No form fields but task lists' checkboxes, which can't be changed.
- Its web images follow the rule above: a link unless the reader loads them, and a `<source>` from the web is dropped.
- Its images by a path (`assets/logo.png`) lose their address before they reach the page: the viewer reads the file through the host, within the folder the person opened, and shows it as a `blob:` URL, so the browser never asks the app's own address for it.

Without the sanitizer (a host with no DOM) the text's HTML shows as written.

### Exported pages

**Export** saves one self-contained `.html` file: the data, the renderer and the fonts are inside it, and it fetches nothing to open. Values the hints mask (`"mask"`) are masked before the data is written into the file, so the file never carries them. A field that is only hidden is still in the file. An exported page has no CSP of its own; what keeps it local is that its code makes no requests (`scripts/check-export.ts` opens one with the network cut off). Web images in it stay links and web sounds ask first, as in the app; it has no setting to load them unasked.

The command line ([cli.md](cli.md)) writes the same page from a terminal. It reads the data file and the files beside it and writes one file; it makes no network requests.

The line under an exported page links to the web app's address (or a licensee's): a link the reader may follow, not a request the page makes. Links other than `http:` and `https:` show as text, since anyone can edit an exported page's settings.

### The `<arbitrary-ui>` tag

The tag ([embedding.md](embedding.md#the-arbitrary-ui-tag)) runs on someone else's page, under that page's policy. It makes no requests: the page hands it the data. Its workers are `blob:` URLs made from code inside the script, its fonts `data:` URLs. Under `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; worker-src blob:` it renders and searches with no violation reported (checked in Chromium against the built script). It writes two kinds of rule into the page's document, fonts and registered CSS properties, and nothing else outside its shadow root.

## The web app

It is a static site: HTML, JavaScript and CSS, no server code. It runs in any current browser. Keeping files listed between visits, opening a folder and saving back to a file use the File System Access API, so they need Chrome or Edge on a computer; elsewhere a file is read once, when picked or dropped.

- **Files and folders:** the browser's file picker, or drag and drop. A file opened alone is read; the browser asks again before the first save writes it back. A folder is opened for reading and writing, because hints and CSS are saved beside its files as they're typed. **Create it**, under a link in markdown to a file that isn't there, makes that file, empty, in the opened folder, only on that click. Each grant is the browser's own permission prompt, per file or folder, and the browser can revoke it.
- **Remembered across visits, in this browser only:** the files and folders opened (as browser file handles in IndexedDB; the browser asks for permission again on a later visit), the last text typed or pasted (in `localStorage`, up to 2 million characters), and display settings. A freeze recorder keeps a short record of clicks and timings before a page freeze in IndexedDB and shows it on the next load; it is never sent anywhere.
- **Installing it** (the browser's "Install app") adds a window of its own and lists it in the operating system's **Open with** for data files (JSON, JSONC, NDJSON, YAML, CSV, TSV, XML, logs, Markdown) and sounds ([`manifest.webmanifest`](../apps/web/static/manifest.webmanifest); `manifest.spec.ts` holds the list to what the app opens). A file opened that way reaches the app as the file a person picks does: a handle to that one file, read in the page, write access asked for before it is saved; the browser asks once per kind of file before the app may open it at all. Pictures and video are left to the system's own apps. A service worker keeps the app's own files so the installed app works offline; it handles only requests to the app's own origin and leaves the rest (web images and sounds) to the browser.
- **No analytics, no telemetry, no third-party scripts.** Fonts and icons ship with the app.

## The VS Code extension

Declared in [`apps/vscode/package.json`](../apps/vscode/package.json).

- **Activation:** only when a preview opens (`onWebviewPanel:arbitraryUi.preview`), from **Open Arbitrary UI Preview to the Side**, **Compare in Arbitrary UI** or **Compare Folder in Arbitrary UI**, or when the person opens a markdown or sound file with it (`onCustomEditor:arbitraryUi.file`, offered in **Open With…**, never the default unless they make it one).
- **Reads:** the data the preview shows (the active file, or the files or folder picked for a comparison), and the files beside it that describe it (`orders.hints.json`, `orders.css`, labels, schema, a song's `.lrc`), only from within the same workspace folder, or the same folder outside a workspace. A file the data names by a path in its workspace folder (`clips/intro.mp3`, `../assets/logo.png`, `/img/a.png` from the workspace folder's root; outside a workspace, in the file's own folder) is read when the preview asks for it to show or play it; a path out of that folder (`..` above it, a path on disk, a URL) is refused ([`folder-path.ts`](../packages/core/src/input/folder-path.ts)). A link in markdown to a path in the same folder opens that file in a tab of its own when the person clicks it, or selects a folder in the Explorer; the same rule refuses a link out of it.
- **Rights:** VS Code has no permission prompts for extensions; like every extension, this one runs with the editor's rights. What it does with them is listed here.
- **Writes:** the person's `workbench.editorAssociations` setting, only when they answer **Always** to opening every file of a kind with it; and only `orders.hints.json` beside the data, when the person clicks **Save to hints**, or as they change a table once they turned on `arbitraryUi.saveViewAutomatically`; each time as an editor edit that Undo takes back. **Always save** turns that setting on in the person's user settings, and **Always load from the web** turns on `arbitraryUi.loadWebMedia` there. Under a link in markdown to a file that isn't there, **Create it** writes that file, empty, within the workspace folder, only on that click. The view picked under **Show as** and the display settings (rows per page, fonts, date and number format…) go into the extension's global state in VS Code, which Settings Sync carries to the person's other machines; nothing from the data goes there.
- **The preview** is a webview with a CSP of its own: `default-src 'none'`, scripts only with a per-load nonce, images from the extension, local data (`data:`, `blob:`) and `https:`, media from local data and `https:`. It has no `connect-src`, so it can't fetch. Web images and sounds follow the web app's rule ([above](#why-images-and-sounds-may-come-from-https)): opening a file loads none, an image stays a link and a sound asks before it plays, and markdown offers to show its images, until the reader turns on `arbitraryUi.loadWebMedia` (off by default). [`csp.spec.ts`](../apps/vscode/src/csp.spec.ts) fails if a directive but `img-src` and `media-src` names a remote source, or if those name any but `https:`.
- **Settings:** a theme, whether the preview follows the cursor, whether table changes save into the hints without asking, and whether images and sounds load from the web without asking (both off by default). It also supplies the hints schema for `*.hints.json` files from its own folder.
- **Untrusted workspaces:** supported, as it runs nothing from the workspace. A workspace's CSS styles the preview; what it names on the web loads only once the reader turns on `arbitraryUi.loadWebMedia` ([above](#why-images-and-sounds-may-come-from-https)).

## The browser extension

A Chromium extension (Manifest V3) that shows the JSON a website loads, in the side panel or a DevTools tab. The manifest is [`apps/chrome/public/manifest.json`](../apps/chrome/public/manifest.json).

**Installing it grants no site.** The manifest has no `host_permissions` and no `content_scripts`, and doesn't ask for `tabs`; [`capture.spec.ts`](../apps/chrome/src/capture.spec.ts) fails the build if that changes.

| Permission                                      | What for                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `activeTab`                                     | A click on the toolbar button lends the extension that one tab, until it leaves the site        |
| `scripting`                                     | Putting its two page scripts into a lent tab, and registering them for sites the person granted |
| `sidePanel`                                     | Its view                                                                                        |
| `storage`                                       | Session storage: which tabs have a panel watching them. No captured data                        |
| `optional_host_permissions`: every http(s) site | Asked for only when the person picks it, one site or all                                        |

A page is read only in one of three ways, each the person's doing:

1. **A click on the toolbar button** lends the extension that tab. Its scripts go in, and the responses the page loads from then on are captured while the panel is open. The browser asks nothing, and nothing carries over once the tab leaves the site.
2. **Reload to capture**, in the panel, asks the browser for that one site (the browser shows its own prompt). From then on the scripts run from the start of each of that site's pages. **Turn off** takes the grant back.
3. **On for every site** asks the browser for every site, with the same effect everywhere.

Until one of these, no script of the extension's is in any page. A compromised update could reach the sites the person granted, not every site.

**What it does inside a page:** a small script in the page wraps `fetch` and XHR to copy each JSON or XML response body as the page receives it; the page still gets its responses unchanged. Bodies are copied only while a panel watches the tab, up to 20 MB each and 32 MB together, the most recent 40 responses; with the panel closed it notes only which responses loaded. The copies stay in that tab's memory and the panel; they are never written to disk or sent anywhere. This script runs in the page's own context, so the page can see it, and could post messages that look like its own: at most, a page can put fake captures into its own list. The extension takes only well-formed messages, and a malformed one breaks nothing after it. Besides responses, the extension's own script reads two things from the page itself, for a panel that watches it: the text of a tab that shows a file instead of a page, and an HTML page's JSON blocks (`<script type="application/json">` and `application/ld+json`: the state and data a server-rendered page wrote into itself), up to 20 MB of each. Neither is kept; each is read again for the next panel.

**DevTools-only build:** `npm run build:extension:devtools` builds the DevTools tab alone, for a company whose review allows no extension that can read a page. Its manifest asks for nothing: no permissions, no sites, no side panel, no page scripts. It reads DevTools' own network log, only while DevTools is open.

The extension isn't in the Chrome Web Store yet; it's built from source and loaded unpacked.

## What the hosting provider sees

The hosted web app is served by Cloudflare Pages, from https://arbitrary-ui.idempotent.space/app. Like the host of any website, Cloudflare sees each request for the app's files: the IP address, the browser (User-Agent), the time and the path. Once the page has loaded it requests nothing more from its host while files are opened and read, and the installed app works offline. File contents are never sent.

**No error reports go to Cloudflare.** Pages adds Network Error Logging headers (`NEL`, `Report-To`) to every response, which would have the browser report failed requests for the site (the URL, the IP address, the error) to Cloudflare. A rule on the domain removes both before they reach the browser. The same app at `arbitrary-ui.pages.dev`, Cloudflare's own domain, still carries them.

**Self-hosting** removes the provider from the picture. The licence allows a company to host the web app inside its own network ([LICENSING.md](../LICENSING.md)). `npm run build` writes the whole app as static files to `apps/web/build/`; any static file server will do. The CSP is in the page itself; serve the headers in `apps/web/build/_headers` as well to add `frame-ancestors 'none'` and the other headers above.

## What ships

Every build (the web app, each extension, the command line) runs [`scripts/licenses.ts`](../scripts/licenses.ts), which writes beside the build's output:

- `THIRD-PARTY-NOTICES.txt`: every third-party package in the build, with its version, licence and licence text.
- `sbom.cdx.json`: a CycloneDX software bill of materials of exactly what that build ships.
- `LICENSE.md`: the product's own licence.

The build fails on a shipped package whose licence isn't on the allowlist in that script: permissive licences (MIT, ISC, BSD, Apache 2.0 and the like) that ask at most for their notice to come along. Copyleft and non-commercial licences would bind what's shipped, so they fail the build until the owner decides.

The source is available to read: every claim on this page can be checked against it.

## Licence

Arbitrary UI is source-available: free for individuals, noncommercial organizations and small companies, paid for bigger companies. The licence texts are in [LICENSE.md](../LICENSE.md); who needs what, and what a commercial licence covers, in [LICENSING.md](../LICENSING.md).

**Price:** not listed yet; each commercial license is priced case by case ([LICENSING.md](../LICENSING.md#prices)).
