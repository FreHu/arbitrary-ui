# Security and privacy

This doc says what Arbitrary UI can read, and what leaves your machine, before you trust it with your data.

- **Everything here is what the code does.** Each claim names the file that does it.
- **Tests hold most claims.** A test fails the build if a claim stops being true.
- **Found a way around one?** [SECURITY.md](../SECURITY.md) says how to report it.

Arbitrary UI turns data files into readable pages. It comes as a web app, a VS Code extension and a Chromium browser extension.

## In short

- **The data never leaves your machine.** There is no backend and no account. The web app is static files. Once loaded, it reads files through the browser and renders them in the page. Its Content Security Policy forbids the page to fetch from, or post a form to, any other origin.
- **Nothing is fetched because a file was opened.**
  - **Web media:** media the data links to on the web, and images the file's CSS names there, load only when you ask, or after you turn that on. It is off by default.
  - **Fonts:** they never load from the web. The policy allows only the app's own fonts and `data:` ones.
- **Each part asks for as little access as it can, and only when you do something:**
  - **Web app:** the files and folders you pick.
  - **VS Code:** the file open in the editor, and the files beside it that describe it.
  - **Orca:** the text of the file you open with it, nothing else.
  - **Browser extension:** nothing at install. A tab when you click its button or its item in the page's right-click menu; a whole site only if you allow it.
- **The hosting provider sees what any website's host sees:** requests for the app's files, with your IP address and browser. It never sees the data. A company that minds can host the static files itself.
- **Every build lists what it ships:** third-party notices, a CycloneDX SBOM, and the license. A dependency under a license that isn't on the allowlist fails the build.

| Host                | What it can read                                                               | What it asks the browser or editor for                                                   | Network                                                |
| ------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Web app             | Files and folders you pick                                                     | File System Access, per file or folder; optionally install                               | Its own files from its host; web media only when asked |
| VS Code extension   | The data shown, and the files beside it that describe it                       | Nothing: VS Code has no extension permissions                                            | Web media only when asked                              |
| Orca plugin         | The text of the file opened with it                                            | Its own storage, for the toolbar's picks and What's new                                  | None: Orca's frame forbids it                          |
| Browser extension   | Responses a page loads, and parts of it you pick, on a tab or site you allowed | Side panel, storage, scripting, a right-click menu item, the clicked tab; sites optional | None of its own                                        |
| DevTools-only build | DevTools' network log, while DevTools is open                                  | Nothing                                                                                  | None of its own                                        |

## No data leaves the machine

### The web app's Content Security Policy

The page carries a Content Security Policy (CSP): the browser's list of where a page may load from or send to. So "nothing leaves the browser" is enforced by the browser, not only promised by the code.

- The policy is defined in [`apps/web/src/csp.ts`](../apps/web/src/csp.ts).
- It is written into the page as a `<meta>` tag at build time.
- The hosted site sends it again as an HTTP header (`scripts/write-headers.ts`). That script also adds `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`.

| Directive              | Allows                                     | Why                                                                                                                                         |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `connect-src`          | `'self'`, `data:`, `blob:`                 | Fetches and XHR, the way a page sends data anywhere: only to its own origin and local data                                                  |
| `script-src`           | `'self'` and the build's own inline hashes | No script from anywhere else                                                                                                                |
| `form-action`          | `'none'`                                   | No form posts anywhere                                                                                                                      |
| `default-src`          | `'self'`                                   | Everything not listed falls back to the page's own origin                                                                                   |
| `object-src`           | `'none'`                                   | No `<object>` or `<embed>` content                                                                                                          |
| `style-src`            | `'self'`, `'unsafe-inline'`                | The framework, the editor and your own CSS write inline styles                                                                              |
| `font-src`             | `'self'`, `data:`                          | Fonts ship with the app                                                                                                                     |
| `worker-src`           | `'self'`, `blob:`                          | Background work (search, schema checks, a song's quality check, timing a markdown file's reading, laying out big diagrams) in local workers |
| `img-src`, `media-src` | `'self'`, `data:`, `blob:`, `https:`       | See below                                                                                                                                   |
| `frame-src`            | `blob:`                                    | A PDF you opened, drawn by the browser's own PDF viewer from the file on your machine. Nothing is framed from the web                       |

[`csp.spec.ts`](../apps/web/src/csp.spec.ts) fails the build in two cases:

- a directive other than `img-src` and `media-src` names a source beyond the page's own origin and local data
- `connect-src` changes

`'self'` is the origin the app is served from. The app's code sends nothing there. Its only requests to its own origin are for its own files: the service worker, the export renderer, and on a self-hosted copy `license-key.txt`, the company's license key ([web-app.md](web-app.md#license)). The public site doesn't ask for that file.

A license key is checked in the browser, against the public keys built into the app. Checking it makes no request ([`license/key.ts`](../packages/core/src/license/key.ts)).

The CSP alone would not stop a changed version of the app from sending data to its own host. That is one more reason a company that minds should host the app itself ([below](#what-the-hosting-provider-sees)).

### Why media may come from `https:`

Data often links to media by URL, such as a product photo, a text-to-speech result or a video. Only the browser can load those, so `img-src` and `media-src` allow `https:`.

Loading one tells its site that someone opened the file, with the IP address, browser and time. So the viewer never loads one by itself:

- **By default, a web image shows as its link.** A web sound asks in a dialog before it plays, naming the site. A music block with songs on the web says which sites they're on until you agree. You answer "once", "always from this site", "always from its domain and subdomains" (`bbc.co.uk` for `www.bbc.co.uk`, found with the Public Suffix List) or "no".
- **No answer allows every site.** That is a choice in the settings, where nothing in a page can make it for you.
- **The sites you allowed load without asking.** The display settings list them, and take one off. In VS Code they are the `arbitraryUi.webMediaSites` setting, and the question is a VS Code dialog, so nothing in the preview can add a site. An entry is written as a Content Security Policy writes a source: `cdn.example.com`, `*.example.com` for its subdomains, `example.com/img/` for a path.
- **A page says how many images from the web it holds** that aren't from an allowed site: in markdown, in table cells, and named in the file's CSS. It offers to show them on that page, or to ask about one site they come from: that page, the site from now on, or its domain. Until then, a markdown image inside a link shows as its alt text in that link, and the CSS that names one is left out.
- **Load media from every site**, in the display settings, loads without asking from any site. In VS Code this is the `arbitraryUi.loadWebMedia` setting. It is off by default.
- **Both are your own settings.** A document can't change them, and neither can a workspace's settings, since VS Code reads them only from your user settings ([`web-media.ts`](../packages/viewer/src/render/web-media.ts)).
- **Images inside the data** (base64, `data:` URIs) and files the data names within the folder you opened are read locally. They always show. A markdown file's embedded files are read the same way, and only from beside the file or below it. An embed that names a URL stays a link and fetches nothing.

A request for web media carries no data from the file beyond the URL the file already contains. `connect-src` keeps scripts from reading the response.

- **It never names the page.** The web app, the VS Code preview and exported pages set `no-referrer` for the whole page (`<meta name="referrer">`, and the hosted site's header). Audio and video have no setting of their own. In the `<arbitrary-ui>` tag, the page around it decides.
- **A tracking pixel is an image.** With loading on, one in the data loads like any other.
  - Its site learns your IP address, browser and the time, so it learns that the file was opened.
  - If your browser sends third-party cookies, the site gets its own cookie back too.
  - Leaving the setting off, and loading one image at a time, avoids this.

#### CSS that comes with a file

CSS that comes with a file follows the same rule, because the policy can't tell its requests apart from ones you agreed to. This covers:

- `orders.css` beside the data
- a `name.theme.css` in its folder
- the command line's `--css` and `--theme`
- the CSS a page gives the `<arbitrary-ui>` tag

Until you turn on loading from the web, the viewer reads the CSS through the browser's own parser. It takes out every address on another site, wherever it stands:

- `url()`, `image-set()`, `@import` and `@font-face` sources
- a custom property's value
- inside `@media`, `@supports`, `@layer` or `@container`
- written with escapes (`u\72l(`) or without a scheme (`//cdn.example.com/…`)

The rest of the CSS applies. Relative paths, `data:` and `blob:` addresses stay.

Once the setting is on, the CSS applies as written, except for its fonts. `font-src` still refuses a font from the web, so only `data:` fonts and your machine's own fonts reach the page ([`web-css.ts`](../packages/viewer/src/render/web-css.ts)).

Markdown's offer to show its images counts only the images in the text. The CSS's images wait for the setting, which the offer's **Always** turns on.

### HTML inside markdown

A markdown file, or a markdown field, may hold HTML of its own, as READMEs do: `<details>`, `<kbd>`, `<sub>`, `<picture>`, `<img width>`. The viewer shows that subset. It removes the rest with DOMPurify ([`safe-html.ts`](../packages/viewer/src/render/markdown/safe-html.ts)), using an allowlist of tags and attributes:

- **Nothing that runs.** No `<script>`, no `on…` attributes, no `javascript:` links. Links open in a new tab with no referrer.
- **Nothing that restyles the page.** No `style` and no `<style>`. No class except the viewer's own markdown classes. No `id` except the ones the viewer gives footnotes, so the text can't take the page's ids.
- **No form fields** except task lists' checkboxes, which can't be changed.
- **Its web images follow the rule above.** They stay a link unless you load them, and a `<source>` from the web is dropped.
- **Its images by a path** (`assets/logo.png`) lose their address before they reach the page. The viewer reads the file through the host, within the folder you opened, and shows it as a `blob:` URL. So the browser never asks the app's own address for it.

Without the sanitizer, in a host with no DOM, the text's HTML shows as written.

### Formulas

An aui file's formulas (`compute`, [aui-file.md](aui-file.md#tables)) are read and run by the viewer's own code ([`infer/formula/`](../packages/core/src/infer/formula)). An aui file may come with a file someone sent, so a formula is treated as untrusted:

- **Nothing compiles to JavaScript.** A formula becomes a tree of the viewer's functions, which no host's policy needs `unsafe-eval` for. ESLint's `no-eval`, `no-implied-eval` and `no-new-func` keep the product's code from it.
- **A formula reads the item's values and nothing else.** It has no loops, no functions of its own, no file or network access, and no way to call JavaScript. Keys such as `__proto__` and `constructor` read as missing fields.
- **Size and time are limited.**
  - A formula past a length or a nesting limit isn't read.
  - A formula that runs past its time budget over a table stops.
  - A `matches()` pattern must be written in the formula itself.
  - A pattern shaped to backtrack forever isn't run, such as a repeated group that repeats inside, or a backreference. The browser can't stop a regular expression halfway, so a time budget can't catch it.

### Exported pages

**Export** saves one self-contained `.html` file. The data and the renderer are inside it, and the fonts when you ask for them. It fetches nothing to open.

- Values the options mask (`"mask"`) are masked before the data is written into the file, so the file never carries them.
- With a `select` option, the file carries only what its query finds. The rest of the document stays behind.
- A field that is only hidden is still in the file.
- An exported page has no CSP of its own. What keeps it local is that its code makes no requests. `scripts/check-export.ts` opens one with the network cut off.
- It opens under a host's policy that allows only inline scripts, such as GitHub's pull request artifacts (`script-src 'unsafe-inline'`). Its code unpacks into an inline script, never a `blob:` one. Where workers are refused, search, selection, diagram layout and a song's quality check run on the page. The schema check and a markdown file's reading time don't run.
- Web images in it stay links, and web sounds ask first, as in the app. It has no setting to load them without asking.
- It carries every file at or below the data's folder that the shown document names by its path: embedded files and their aui files, images, songs, lyrics, shaders, an opened PDF. Sending the page sends those files too.
- A PDF shows in a frame from a `blob:` address, which the browser's own viewer draws. The page gives the blob the type `application/pdf` whatever the file's bytes are, so a `.pdf` that holds HTML can't run as a page in the frame. Where a host sandboxes the page (GitHub's pull request artifacts), Chrome refuses its viewer: the PDF shows as its name and size, with a link to open it in a new tab.
  - A file is carried only when the document names it. A name that a mask covers or that `select` leaves out doesn't count.
  - An embedded file over 10 MB (3 MB for a workbook) isn't carried: the page shows it as a link, as the app does.
  - A file in a folder above the data's isn't carried, and shows as missing.

The command line ([cli.md](cli.md)) writes the same page from a terminal. It reads the data file and the files beside it, and writes one file. It makes no network requests. It checks a license key for the brand flags on your machine, from an environment variable or a file in your config folder.

The line under an exported page links to the web app's address, or to a licensee's. That is a link you may follow, not a request the page makes. Links other than `http:` and `https:` show as text, because anyone can edit an exported page's settings.

### The `<arbitrary-ui>` tag

The tag ([embedding.md](embedding.md#the-arbitrary-ui-tag)) runs on someone else's page, under that page's policy. It requests only its own files, from where its script is: the page hands it the data.

- Its workers are `blob:` URLs made from code inside the script. Its chunks and fonts are files beside it, from where the page loads it.
- It renders and searches with no violation reported under this policy, checked in Chromium against the built script, its chunks and fonts loading: `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; img-src data: blob:; worker-src blob:`.
- It writes two kinds of rule into the page's document: fonts and registered CSS properties. It writes nothing else outside its shadow root.
- Web media asks the reader first, as in the app. The page can name sites that load without asking, or every site, with `web-media`: it chose to show the data, and it decides what its own page loads. The reader is asked about the rest each time, because the tag keeps nothing in the page's storage.

## The web app

It is a static site: HTML, JavaScript and CSS, with no server code. It runs in any current browser.

Some features use the File System Access API, so they need Chrome or Edge on a computer. Elsewhere, a file is read once, when you pick or drop it. These features are:

- keeping files listed between visits
- opening a folder
- saving back to a file

### Files and folders

You open them with the browser's file picker, or by drag and drop.

- **A file opened alone** is read. The browser asks again before the first save writes it back.
- **A value changed in the preview** with **Edit values** changes the text in the page only. The file is written when you save it. A column renamed in the file is renamed in its aui file too, which is saved beside it as an edit typed into it would be.
- **A folder** is opened for reading and writing, because aui files and CSS are saved beside its files as you type them.
- **Create it**, under a link in markdown to a file that isn't there, makes that file, empty, in the opened folder. It does so only on that click.
- **Each grant** is the browser's own permission prompt, per file or folder. The browser can revoke it.

### Remembered across visits, in this browser only

- the files and folders opened, as browser file handles in IndexedDB. The browser asks for permission again on a later visit.
- the last text typed, pasted, or opened from a file the browser doesn't remember, with the file's name, in `localStorage`, up to 2 million characters. The text of a remembered file is never copied there, so forgetting the file leaves none of it.
- display settings, and the newest version What's new has shown
- for each tab, in `sessionStorage`, whether it shows Home or a document: one word, nothing of a file, gone when the tab closes
- on a self-hosted copy, a license key pasted into the settings, and whether the license notice was dismissed
- a freeze recorder's short record of clicks and timings before a page freeze, in IndexedDB. It shows on the next load and is never sent anywhere.

### Installing it

The browser's "Install app" gives the app a window of its own.

- **Open with:** the operating system lists the app for data files and sounds ([`manifest.webmanifest`](../apps/web/static/manifest.webmanifest)).
  - The data files are JSON, JSONC, NDJSON, YAML, TOML, CSV, TSV, XML, logs, Markdown, Parquet, Excel workbooks and LRC lyrics.
  - `manifest.spec.ts` holds the list to what the app opens.
  - Images and video are left to the system's own apps.

A file opened that way reaches the app the same way as a file you pick:

- The app gets a handle to that one file and reads it in the page.
- Write access is asked for before it is saved.
- The browser asks once per kind of file before the app may open it at all.

A service worker keeps the app's own files, so the installed app works offline. It handles only requests to the app's own origin. It leaves the rest, such as web media, to the browser.

### No tracking

There are no analytics, no telemetry and no third-party scripts. Fonts and icons ship with the app.

## The VS Code extension

It is declared in [`apps/vscode/package.json`](../apps/vscode/package.json).

### Activation

It activates when a preview opens (`onWebviewPanel:arbitraryUi.preview`). That happens from:

- **Open Arbitrary UI to the Side**
- **Compare in Arbitrary UI** or **Open Folder in Arbitrary UI**
- opening a file with it (`onCustomEditor:arbitraryUi.file`, or `onCustomEditor:arbitraryUi.text` for markdown, CSV and TSV, and `onCustomEditor:arbitraryUi.largeText` for those over 50 MB). It is offered in **Open With…**, and is never the default unless you make it one.

It also activates when a CSV or TSV file's text opens (`onLanguage:csv`, `onLanguage:tsv`), to color its columns in VS Code's editor. That reads the text the editor already holds and nothing else.

**Browse the Arbitrary UI Examples**, in the Command Palette, opens the examples on the site in your browser. VS Code asks before it opens the address. The extension sends nothing itself.

### Reads

- **The data the preview shows:** the active file, or the files or folder picked for a comparison.
- **The files beside it that describe it:** `orders.aui.json`, the `aui.json` of its folder, `orders.css`, schema, a song's `.lrc`. It reads them only from within the same workspace folder, or the same folder outside a workspace.
- **A file the data names by a path**, when the preview asks for it to show or play it. Examples: `clips/intro.mp3`, `../assets/logo.png`, or `/img/a.png` from the workspace folder's root. Outside a workspace, the path is read in the file's own folder.
- **A path out of that folder is refused**, such as `..` above it, a path on disk or a URL ([`folder-path.ts`](../packages/core/src/input/folder-path.ts)).
- **The names of the files at and below the file's folder** that the preview can show, when you type `/embed` while editing a markdown file. Only their names and paths, no contents, and a few hundred at most ([`files-below.ts`](../packages/core/src/input/files-below.ts)).
- **A link in markdown** to a path in the same folder opens that file in a tab of its own when you click it, or selects a folder in the Explorer. The same rule refuses a link out of the folder.

### Rights

VS Code has no permission prompts for extensions. Like every extension, this one runs with the editor's rights. What it does with them is listed here.

### Writes

- **`workbench.editorAssociations`**, your setting, only when you answer **Always** to opening every file of a kind with it.
- **`orders.aui.json` beside the data.** It writes when you click **Save view**, or as you change a table once you have turned on `arbitraryUi.saveViewAutomatically`. Each write is an editor edit that Undo takes back.
- **`orders.aui.json` again, when you rename a column in the data** with **Edit values** on: the column's name is changed where it is written in the aui file, and the file saved.
- **The data file itself**, when you change a table's cell, or with **Edit values** on a markdown file's text. In the preview beside a text editor, the one value is written and the file saved, each time. A file with unsaved changes in its editor takes the change among them and isn't saved. A file opened with **Open With… → Arbitrary UI** takes the change unsaved, until you save it. A file over 50 MB has no text editor to hold it: the change is written into its bytes at once. Nothing is written where the file no longer holds what the preview read.
- **Your user settings:** **Always save** turns on `arbitraryUi.saveViewAutomatically`. **Always from …** in the dialog before media loads adds a site to `arbitraryUi.webMediaSites`. Nothing in the preview turns on `arbitraryUi.loadWebMedia`: only you do, in the settings.
- **A new, empty file**, when you click **Create it** under a link in markdown to a file that isn't there. It is written within the workspace folder, only on that click.
- **The extension's global state in VS Code:** the view picked under **Show as**, and the display settings, such as rows per page, fonts, and date and number format. Settings Sync carries them to your other machines. Nothing from the data goes there. It also keeps the extension's version last shown in What's new on this machine, so the preview shows it once after an update; that one stays on the machine.

### The preview

The preview is a webview with a CSP of its own:

- `default-src 'none'`
- scripts only from the extension: the page's one script tag carries a per-load nonce, and the code it loads later (markdown's live editing) comes from the extension's own files
- images from the extension, local data (`data:`, `blob:`) and `https:`
- media from local data and `https:`

It has no `connect-src`, so it can't fetch.

Web media follows the web app's rule ([above](#why-media-may-come-from-https)). Opening a file loads none. An image stays a link, a sound asks before it plays, and markdown offers to show its images. Media from a site in `arbitraryUi.webMediaSites` loads without asking, and from every site once you turn on `arbitraryUi.loadWebMedia`, which is off by default.

[`csp.spec.ts`](../apps/vscode/src/csp.spec.ts) fails if a directive other than `img-src` and `media-src` names a remote source, or if those two name any remote source other than `https:`.

### Settings

- a theme
- whether the preview follows the cursor
- whether table changes save into the aui file without asking (off by default)
- whether media loads from the web without asking (off by default)

It also supplies the aui file's JSON Schema for `*.aui.json` and `aui.json` files, from its own folder.

### Untrusted workspaces

They are supported, because the extension runs nothing from the workspace. A workspace's CSS styles the preview. What the CSS names on the web loads only from a site you allowed, or once you turn on `arbitraryUi.loadWebMedia` ([above](#why-media-may-come-from-https)).

## The Orca plugin

It is declared in [`apps/orca/plugin-source.json`](../apps/orca/plugin-source.json). It runs as a sandboxed editor (`sandboxed-ui`): only its own page, in a frame Orca isolates, with no worker and no Node process. Big diagrams are laid out on the page there, which holds it up while they are.

- **Reads:** the text of the file you open with it. Orca never gives it the file's name, its path or anything beside it.
- **Writes:** a value you change with Edit on, into the open tab's text (`document.applyEdit`). Orca saves it to the file when you save the tab, and refuses it for a read-only tab. Its own storage in Orca (`storage:own`) keeps the toolbar's picks: the view and the display settings. It also keeps the version What's new last showed, and its setting.
- **Network:** none. Orca's frame policy allows only the plugin's own files and local data (`data:`, `blob:`), so web media never loads, even when asked.
- **Links:** a web or mail link you click opens in your browser through Orca (`shell.openExternal`), which asks first for a site you haven't allowed for the plugin. The page itself never follows it.
- **Approval:** Orca shows this access and asks before it loads the plugin, and again when a new version asks for more.

## The browser extension

A Chromium extension (Manifest V3) that shows the JSON a website loads, in the side panel or a DevTools tab. The manifest is [`apps/chrome/public/manifest.json`](../apps/chrome/public/manifest.json).

**Installing it grants no site.** The manifest has no `host_permissions` and no `content_scripts`, and doesn't ask for `tabs`. [`capture.spec.ts`](../apps/chrome/src/capture.spec.ts) fails the build if that changes.

| Permission                                      | What for                                                                                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`                                     | A click on the toolbar button or the menu item lends the extension that one tab, until it leaves the site                                     |
| `contextMenus`                                  | **Show in Arbitrary UI…** in a web page's right-click menu                                                                                    |
| `scripting`                                     | Putting its page scripts into a lent tab, and registering two of them for sites you granted                                                   |
| `sidePanel`                                     | Its view                                                                                                                                      |
| `storage`                                       | Session storage: which tabs have a panel watching them. Local storage: the version last shown in What's new and its setting. No captured data |
| `optional_host_permissions`: every http(s) site | Asked for only when you pick it, one site or all                                                                                              |

The browser shows no warning for `contextMenus` at install. The menu item is listed on every web page, but nothing of the extension's goes into a page until you choose it.

A page is read in only one of three ways, and each is your own doing:

1. **A click on the toolbar button, or on Show in Arbitrary UI…** in the page's right-click menu, lends the extension that tab.
   - Its scripts go in.
   - The responses the page loads from then on are captured while the panel is open.
   - The browser asks nothing, and nothing carries over once the tab leaves the site.
2. **Reload to capture**, in the panel, asks the browser for that one site, with the browser's own prompt. From then on the scripts run from the start of each of that site's pages. **Turn off** takes the grant back.
3. **On for every site** asks the browser for every site, with the same effect everywhere.

Until you do one of these, no script of the extension's is in any page. A compromised update could reach the sites you granted, not every site.

### What it does inside a page

A small script in the page wraps `fetch` and XHR, to copy each JSON, TOML or XML response body as the page receives it. The page still gets its responses unchanged.

- Bodies are copied only while a panel watches the tab.
- The limits are 20 MB per body, 32 MB together, and the most recent 40 responses.
- With the panel closed, it notes only which responses loaded.
- The copies stay in that tab's memory and the panel. They are never written to disk or sent anywhere.

This script runs in the page's own context. So the page can see it, and could post messages that look like the script's own. At most, a page can put fake captures into its own list. The extension takes only well-formed messages, and a malformed one breaks nothing after it.

Besides responses, the extension's own script reads three things from the page itself, for a panel that watches it. It reads up to 20 MB of the first two:

- the text of a tab that shows a file instead of a page
- an HTML page's JSON blocks (`<script type="application/json">` and `application/ld+json`). These hold the state and data a server-rendered page wrote into itself.
- what the page's markup says about it: its `<title>`, `<meta>` tags with a name or property, `<link>` tags with a rel, and its language, up to 500 tags of each kind

None of it is kept. Each is read again for the next panel.

**Show in Arbitrary UI…** also puts in a third script, the picker, on that one tab and only then. It never runs by itself, not even on sites you granted.

- With text selected, it takes that text and is done.
- Otherwise it outlines the block under the pointer until you click one or press Esc. The click goes to the picker, not to the page, so a link under it isn't followed. Then it takes its outline away.
- What you picked stays in that tab's memory and the panel, beside the captured responses, up to 20 MB. It is never written to disk or sent anywhere.
- The picker runs in the extension's own context, which the page's scripts can't see or post to.

### DevTools-only build

`npm run build:extension:devtools` builds the DevTools tab alone. It is meant for a company whose review allows no extension that can read a page.

- Its manifest asks for nothing: no permissions, no sites, no side panel, no page scripts.
- It reads DevTools' own network log, only while DevTools is open.

The Chrome Web Store has the whole extension. The DevTools-only build isn't in the store: you build it from source and load it unpacked.

## What the hosting provider sees

Cloudflare Pages serves the hosted web app, from https://ui.arbitrary.one/app.

Like the host of any website, Cloudflare sees each request for the app's files: the IP address, the browser (User-Agent), the time and the path. Once the page has loaded, it requests nothing more from its host while files are opened and read. The installed app works offline. File contents are never sent.

**No error reports go to Cloudflare.**

- **The headers:** Pages adds Network Error Logging headers (`NEL`, `Report-To`) to every response.
- **What they would send:** the browser would report failed requests for the site to Cloudflare, with the URL, the IP address and the error.
- **The fix:** a rule on the domain removes both headers before they reach the browser.
- **The exception:** the same app at `arbitrary-ui.pages.dev`, Cloudflare's own domain, still carries them.

**Self-hosting** takes the provider out of the picture. A commercial license lets a company host the web app inside its own network ([licensing](https://ui.arbitrary.one/business#licensing)).

- `npm run build` writes the whole app as static files to `apps/web/build/`. Any static file server will do.
- The CSP is in the page itself.
- Also serve the headers in `apps/web/build/_headers`, to add `frame-ancestors 'none'` and the other headers above.

## What ships

Every build runs [`scripts/licenses.ts`](../scripts/licenses.ts). That covers the web app, each extension and the command line. It writes these beside the build's output:

- `THIRD-PARTY-NOTICES.txt`: every third-party package in the build, with its version, license and license text.
- `sbom.cdx.json`: a CycloneDX software bill of materials of exactly what that build ships.
- `LICENSE.md`: the product's own license.

The build fails on a shipped package whose license isn't on the allowlist in that script.

- **Allowed:** permissive licenses (MIT, ISC, BSD, Apache 2.0 and the like). They ask at most for their notice to come along.
- **Refused:** copyleft and non-commercial licenses would bind what's shipped. They fail the build until the maintainer decides.

## License

Arbitrary UI is source-available. Using the builds LICENSE.md lists is free for everyone, companies included. A company that builds on the code, hosting its own copy or building the viewer into its own tools, pays.

- The license texts are in [LICENSE.md](../LICENSE.md).
- [The licensing page](https://ui.arbitrary.one/business#licensing) says who needs what, and what a commercial license covers. The license itself is Common Paper's standard [Software License Agreement](https://commonpaper.com/standards/software-license-agreement/), with what a company buys on its cover page.

**Price:** not listed yet. Each commercial license is priced case by case.
