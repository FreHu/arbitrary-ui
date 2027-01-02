# Security and privacy

This doc says what Arbitrary UI can read, and what leaves your machine, before you trust it with your data.

- **Each claim names the file that does it**, and the test that fails the build when it stops being true, where there is one.
- **Found a way around one?** [SECURITY.md](../SECURITY.md) says how to report it.

## In short

- **Your data never leaves your machine without your say.** There is no backend, no account, no analytics and no telemetry.
- **Opening a file fetches nothing from the web, with one exception in VS Code.** There, the JSON Schema that a file, or an aui file beside it, names loads from the sites VS Code's own settings trust ([details](#schemas-from-the-web)). Everything else on the web loads only after you agree: images, sounds, videos, and schemas from other sites.
- **Each part asks for as little access as it can:**
  - **Web app:** the files and folders you pick.
  - **VS Code:** the file you preview, and the files its folder or workspace holds for it.
  - **Orca:** the content of the file you open with it, nothing else.
  - **DeepSeek Harness:** the workspace files you open, and the files beside them, through DeepSeek Harness's file service and its file policy. Edits and Save view write only where that policy allows.
  - **Browser extension:** nothing at install. A tab when you click its button or its item in the page's right-click menu; a whole site only if you allow it.
- **The web app's host sees requests for the app's files**, with your IP address and browser. It never sees your data. A company can [host the app itself](#what-the-hosting-provider-sees).
- **Every build lists what it ships**: notices, an SBOM and the license.

| Host                    | What it can read                                                               | What it asks the browser or editor for                                                                    | Network                                                                        |
| ----------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Web app                 | Files and folders you pick                                                     | File System Access, per file or folder; optionally install                                                | Its own files from its host; web media only when asked                         |
| VS Code extension       | The data shown, and the files it uses in the same workspace folder             | Nothing: VS Code has no extension permissions                                                             | Schemas from sites VS Code trusts; web media and other schemas only when asked |
| Orca plugin             | The content of the file opened with it                                         | Its own storage, for the toolbar's picks and What's new                                                   | None: Orca's frame forbids it                                                  |
| DeepSeek Harness plugin | The workspace files you open, and the files beside them                        | DeepSeek Harness's file service, under the Session's file policy; browser storage for the toolbar's picks | None of its own                                                                |
| Browser extension       | Responses a page loads, and parts of it you pick, on a tab or site you allowed | Side panel, storage, scripting, a right-click menu item, the clicked tab; sites optional                  | Web media only when asked                                                      |
| DevTools-only build     | DevTools' network log, while DevTools is open                                  | Nothing                                                                                                   | Web media only when asked                                                      |

## No data leaves the machine

### The web app's Content Security Policy

A Content Security Policy (CSP) is the browser's list of where a page may load from or send to. So the browser enforces this, not only the code.

- The policy is in [`apps/web/src/csp.ts`](../apps/web/src/csp.ts), and the build writes it into the page.
- The hosted site also sends it as an HTTP header, with `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff` ([`write-headers.ts`](../scripts/write-headers.ts)).

| Directive              | Allows                                     | Why                                                                                |
| ---------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `connect-src`          | `'self'`, `data:`, `blob:`                 | Fetches, the way a page sends data anywhere: only to its own origin and local data |
| `script-src`           | `'self'` and the build's own inline hashes | No script from anywhere else                                                       |
| `form-action`          | `'none'`                                   | No form posts anywhere                                                             |
| `default-src`          | `'self'`                                   | Everything not listed falls back to the page's own origin                          |
| `base-uri`             | `'self'`                                   | Nothing can point the page's own addresses at another site                         |
| `object-src`           | `'none'`                                   | No `<object>` or `<embed>` content                                                 |
| `style-src`            | `'self'`, `'unsafe-inline'`                | The framework, the editor and your own CSS write inline styles                     |
| `font-src`             | `'self'`, `data:`                          | Fonts ship with the app                                                            |
| `worker-src`           | `'self'`, `blob:`                          | Background work, such as search, in local workers                                  |
| `img-src`, `media-src` | `'self'`, `data:`, `blob:`, `https:`       | [Below](#why-media-may-come-from-https)                                            |
| `frame-src`            | `blob:`                                    | A PDF you opened, in the browser's own PDF viewer. Nothing is framed from the web  |

[`csp.spec.ts`](../apps/web/src/csp.spec.ts) fails if a directive other than `img-src` and `media-src` names a remote source, or if `connect-src` changes.

`'self'` is the origin the app is served from. The app requests only its own files there. A self-hosted copy also asks for `license-key.txt`. A license key is checked in the browser, with no request ([`license/key.ts`](../packages/core/src/license/key.ts), `key.spec.ts`).

> [!NOTE]
> The policy can't stop a changed version of the app from sending data to its own host. If that matters to you, host the app yourself.

### Why media may come from `https:`

Data often links to images, sounds and videos on the web. Loading one tells its site that someone opened the file, with your IP address, browser and the time. So the viewer never loads one by itself ([`web-media.ts`](../packages/viewer/src/render/web-media.ts)):

- **An image shows as its link, and a sound asks before it plays.** The question names the site. You can allow it once, always from that site, or always from its domain. In the viewer's own question, **Cancel** has the focus as it opens, so a stray Enter or Esc loads nothing.
- **A page with web images offers to show them.** Your answer holds for that document alone.
- **Load media from every site** is a setting, off by default. The settings also list the sites you allowed.
- **A document can't change your answer.** In VS Code, a workspace can't either: both of the extension's settings are read from your user settings only (`"scope": "application"` in [`package.json`](../apps/vscode/package.json)).

A request carries the address and nothing else from the file. **The address can hold your data, though:** a formula in an aui file can build one from the file's values.

- **An image, sound or video at such an address waits for your answer**, even when you allowed its site or every site ([`built-address.ts`](../packages/viewer/src/render/built-address.ts), `built-address.svelte.spec.ts`). The question names every site that waits on the page and shows one of the addresses. Your answer covers those sites in that document, and isn't kept. A site that turns up later, such as on another page of a table, asks again.
- **A link sends its address when you click it.** Its tooltip shows the whole address if a formula built it.
- **An address that stands in the data counts as written**, also when a formula only passes it on. The aui file can then choose which one loads.

The request doesn't name the page it came from. In the `<arbitrary-ui>` tag, the page around it decides that.

If your browser sends third-party cookies, the site gets its own cookie back. A tracking pixel in the data is an image like any other.

#### CSS that comes with a file

The viewer takes out every web address that may not load, however it is written, and applies the rest of the CSS ([`web-css.ts`](../packages/viewer/src/render/web-css.ts), `web-css.spec.ts` and `web-css.svelte.spec.ts`).

- **CSS beside the data waits for your answer**, even when you allowed its site or every site. A rule can load an image only where the data holds a certain text, so the request itself tells what is in the file. The note above the page names the sites, those in the CSS of embedded files too. Your answer covers those sites in that document alone. A site that turns up later asks again. An exported page asks its own reader.
- **What you write in the web app's CSS tab waits too**: the tab also shows the CSS beside the data, and the app doesn't tell the two apart.
- **A theme you choose, `--css` and the tag's `css` property load from the sites allowed.** They come from you or from the page around the tag. A theme can tell a site the same things, so choose one you trust.

In the web app and VS Code, a font never loads from the web, even once you allow every site: `font-src` refuses it.

### HTML inside markdown

A markdown file may hold HTML, as READMEs do. The viewer keeps an allowlist of tags and attributes, and DOMPurify removes the rest. A tag no element has, such as `<repository-url>`, shows as text ([`safe-html.ts`](../packages/viewer/src/render/markdown/safe-html.ts), `markdown.svelte.spec.ts`):

- **Nothing that runs:** no `<script>`, no `on…` attributes, no `javascript:` links.
- **Nothing that restyles the page or takes its ids:** no `style`, no class or id of the text's own.
- **No form fields**, except task boxes.
- **Its web images follow the rule above.** An image by a path is read from the folder you opened, never requested from the app's address.

### Formulas

An aui file may come with a file someone sent, so its formulas are treated as untrusted ([`infer/formula/`](../packages/core/src/infer/formula)):

- **Nothing compiles to JavaScript.** A formula runs as the viewer's own functions. ESLint's `no-eval`, `no-implied-eval` and `no-new-func` keep code made from text out of everything that ships.
- **A formula reads the item's values and nothing else.** It has no loops and no file or network access.
- **Size and time are limited.** A formula too long or nested too deep isn't read (`syntax.spec.ts`), and one that runs too long over a table stops. A `matches()` pattern that could backtrack forever isn't run (`patterns.spec.ts`).

### Exported pages

**Export**, in the web app, VS Code and DeepSeek Harness, and the [command line](cli.md) write one `.html` file with the data and the code inside. It fetches nothing to open: [`check-export.ts`](../scripts/check-export.ts) opens one with the network cut off, before each release.

What the file holds matters when you send it:

- **A mask belongs to a field.** It hides that field's values wherever the field is, mostly a table's column, and the export holds only the mask, in the files that go with it too ([`masked-file.ts`](../packages/core/src/input/masked-file.ts), `masked-exports.spec.ts` in each host). It doesn't look for the same value elsewhere. An address you mask in a column still stands in the text around the table, in a heading, in another field or file, in a comment, a description or a schema's examples, or in a Parquet file's column summary, unless you mask it there. Read what you send.
  To mask a Parquet file's column summary, mask `min`, `max` and `values` by name, or one column's entry by its place, such as `"$.columns[2]"`.
- **With `select`, only what the query finds is in it.**
- **What is wrong with its files is in it**: their names, the lines a warning names and each key written twice. A key that a mask or `select` leaves out of the page isn't named.
- **Nothing is exported while an aui file doesn't read**, the data's own or a folder's `aui.json`: its masks aren't known.
- **Nothing is exported while a file that would go with it can't be read**, such as a locked one, or in DeepSeek Harness one over 32 MiB. The message names the files.
- **Its text and the first items of each table are in it as plain text too**, hidden in the page wherever JavaScript runs, so system search, mail filters and previews can read them.
- **A hidden field is still in it.** Hiding only stops showing it.
- **A value hidden by CSS is still in it**, whether the CSS removes it from view, covers it or blurs it.
- **The files the document shows or links to are included with it**, at or below its folder ([`document-files.ts`](../packages/core/src/input/document-files.ts)). In markdown those are embeds, images, links and the songs of a music block. In data, each file the page draws from a path (a picture, a sound or a video), and where a link leads: the `link` option's, or one in a field shown as markdown. A path that shows as text brings nothing, as nobody can open it there. Of an aui file, the schema it names, a path in the quotes of a `link` formula, and one in `compute` or `check` that the page draws. Of a schema, its `$ref`s. A linked file brings what it shows, and the files the `$ref`s in its data name. What it only links to stays behind. A file shown in place, such as an embed, brings what it links to as well, as its links are on the page. A name in a sentence, in code, in a log or in plain text brings nothing, nor does one in a label, a description, a note or a comment. The aui file, CSS and schema beside each go along as they are, but for the values a mask hides.
- **You see what is included before it is saved**: **Export** opens a dialog each time, with the files that are included and what is hidden or masked in each, the document itself among them. You choose which linked files go. A file you untick isn't in the page, but the words of its link are, and the page's source lists the link's address as your text writes it. The command line doesn't ask, and takes the files one link away.
- **Whoever gets the page can open those files with a click** on the link that leads there, and read the others in the page's source. The page reads them from itself, and asks nothing of the network.
- **A mask in another document counts only if that document is included.** An included file is masked by its own aui file, its folder's, and what the included documents say of it. An excluded one, such as a page two links away, speaks only for itself: a value it alone masks shows in a file it shares with your document.
- **Of the options, only those its data has a use for are in the page**: for a field of the document, of a file it embeds, or a column the options add. It doesn't matter whether its own aui file or its folder's `aui.json` sets them. What you wrote for other files, or for a field that `select` leaves out, stays behind, except `hidden` and `mask`: those stay with the field's name, so that nothing you meant to keep back can show ([`used-keys.ts`](../packages/core/src/infer/used-keys.ts)). Options on `"$"` are all in it, with the columns and notes they name. A zip holds your own aui file as you wrote it.
- **Of the `aui.json` beside a file that goes with it, only what applies to the files that go is in it**: options for fields they hold, options on `"$"`, and the `files` entries that match them, each naming those files alone. `hidden` and `mask` set for every file, or in such an entry, stay with the field's name even where no file that goes has the field. Its comments and all else it says of other files stay behind ([`folder-aui-out.ts`](../packages/core/src/input/folder-aui-out.ts)). An option goes in whole, so a label or a `values` list for a field two files share holds what you wrote for both, and a formula or column list on `"$"` names the columns it names.
- **What can't go is left out, and the export says so.** An embed too large to show in place stays a link. A file that can't be written with its values masked, such as a workbook or XML, doesn't go. Nor does a linked markdown file that would freeze the app to read, where a mask applies to it. Where a markdown page embeds it, the page holds its masked data instead.

**A token opened alone, or compared, goes into a page decoded, without its signature**, so the page's copy isn't accepted where a signature is checked. Its contents all go in: mask a credential among them, such as an `access_token`. An unsigned token (`alg: none`) can be made again from the page. A token inside other data goes in whole, unless you mask it.

**Data and settings, zipped** follows the same rules, but holds a token as it is in the file. Data with masks goes in its own format, or as JSON where that can't be written back, such as XML, or where its text holds something the app doesn't show, such as a key written twice. A file the app only reads, such as Parquet or a workbook, goes into the zip as it is, so the choice is off once a mask hides something in it.

An exported page has no CSP of its own. What keeps it local is that its code makes no requests. Web images in it stay links, and web sounds ask first.

### The `<arbitrary-ui>` tag

The tag runs on someone else's page, under that page's policy. The page hands it the data, and it requests only its own files, from where its script is. Web media asks the reader first, unless the page allows sites with `web-media`. The strictest policy it works under is in [embedding.md](embedding.md#what-the-pages-security-policy-must-allow), and is checked in Chromium before each release.

## The web app

It is a static site: HTML, JavaScript and CSS, with no server code and no third-party scripts.

### Files and folders

The browser asks before the app may read a folder or write a file, for each one, and you can take that back in the browser.

- **A data file is written when you save it.**
- **An aui file, CSS or schema is written as you type it**, into the folder you opened. A column you rename in the data is renamed in its aui file with the data file's save, not before.
- **Create it**, under a link to a missing file, makes that file, empty.

### The clipboard

**Paste** on Home reads the clipboard's text, only when you click it. The browser asks first, and Chrome remembers your answer for the site. If you block it, a field opens to paste into, which needs no permission ([`paste.ts`](../apps/web/src/routes/app/paste.ts)).

### Remembered across visits, in this browser only

- **The files and folders you opened**, as the browser's references to them, not their text.
- **The last text you pasted or typed**, or the text of the last file you opened where the browser can't open it again, with its options, CSS, schema and view ([`kept-text.ts`](../apps/web/src/routes/app/kept-text.ts), `kept-text.spec.ts`). A text that is an access token (JWT) alone isn't kept, nor is a comparison with one. One inside other data, such as a login's response, is kept with it.
- **Which remembered files you compared last**, with the choices you made in the view, such as a filter's values ([`kept-comparison.ts`](../apps/web/src/routes/app/kept-comparison.ts), `page-compared.svelte.spec.ts`). Forgetting one of the files removes it.
- **The name of what you open**, in the browser's own history, as the page's title and, for a file in a folder you opened, its address. A browser that syncs its history sends it along.
- **Your settings**, the sites you allowed, and a license key on a self-hosted copy.
- **A short record of what you clicked before the page froze**, shown to you on the next load. It is never sent.

**Start over** on the Settings page removes all of it but the license key.

### Installing it

The installed app is offered for data and audio files in your system's **Open with** ([`manifest.webmanifest`](../apps/web/static/manifest.webmanifest), `manifest.spec.ts`). It gets only the file you open that way. A service worker keeps the app's own files from your first visit on, so the app works offline, installed or not.

## The VS Code extension

VS Code has no permissions for extensions: like every other, this one runs with the editor's rights. What it does with them is below. It is declared in [`apps/vscode/package.json`](../apps/vscode/package.json).

It starts when you open a preview, or when a CSV or TSV file opens, to color its columns.

### Reads

- **The data the preview shows.**
- **The files that describe it**: its aui file, the folder's `aui.json`, CSS, schema, and a song's lyrics.
- **Files the data names by a path**, when the preview shows them. A path out of the workspace folder is refused ([`folder-path.ts`](../packages/core/src/input/folder-path.ts), `folder-path.spec.ts`). Outside a workspace, the file's own folder is the limit.
- **Files in a linked folder**, wherever the link leads. A symlink or a Windows junction inside the workspace is followed, as VS Code itself does. An export carries files reached that way.
- **The names of files below the file's folder**, when you insert a file while editing markdown, or export ([`files-below.ts`](../packages/core/src/input/files-below.ts)).

### Writes

- **The data file**, when you change a value. In the preview beside the text and in files over 50 MB, that is at once. In a tab from **Open With…**, it is when you save.
- **The aui file beside the data**, on **Save view**, on every change of the view once you turn on **Always save**, and when you rename a column: with the data file's save, not before.
- **An aui file you pick**, for the rules of a comparison.
- **A JSON Schema beside the data**, on **Make JSON Schema from the Data**. It asks before it replaces one. Made from several files, it goes only where you say in the save dialog.
- **The folder's `aui.json`**, after a schema was made from several files: one entry that names it, and only once you agree to the entry shown. The file is then saved, with any unsaved changes you have in it.
- **A file you save from the preview**, such as an exported page, a chart's image or a table's CSV: only where you say in VS Code's save dialog.
- **A new, empty file**, on **Create it** under a link to a missing file.
- **Your user settings**, when you answer **Always**: `workbench.editorAssociations` and `workbench.diffEditorAssociations` for a kind of file, `arbitraryUi.webMediaSites` for a site, and `arbitraryUi.saveViewAutomatically` for **Always save**.
- **VS Code's own storage for extensions**: display settings, what you picked in the preview (such as the outline hidden), which questions you answered, and which aui file keeps a comparison's rules. Settings Sync carries the display settings. Of the data, only the address of a schema loaded from the web is there, with the schema's copy.

By default it changes two things in VS Code: a diff of two images opens in it (`workbench.diffEditorAssociations`), and the preview's editor group is locked, so files open beside it (`workbench.editor.autoLockGroups`). Your own settings win over both.

### The preview

The preview has a CSP of its own ([`csp.ts`](../apps/vscode/src/csp.ts)): `default-src 'none'`, scripts only from the extension, and no `connect-src`, so it can't fetch: a schema is loaded by the extension's own process. The code an exported page carries ships with the extension, which hands it over. Images and media may come from `https:`, under [the rule above](#why-media-may-come-from-https). [`csp.spec.ts`](../apps/vscode/src/csp.spec.ts) holds this.

### Schemas from the web

A file can name its JSON Schema by a web address. The preview then does one of these:

- **It loads the schema without asking**, where VS Code's own JSON editor would load one: `json.schemaDownload.enable` is on, and the address is on this machine or matches `json.schemaDownload.trustedDomains`. VS Code comes with a few sites in that list, such as schemastore.org. The extension only reads these settings ([`trusted-domains.ts`](../apps/vscode/src/trusted-domains.ts), `trusted-domains.spec.ts`).
- **It asks**, for any other site, and only once you click **Load schema**. The question shows the whole address. **Always** adds the site to `arbitraryUi.webMediaSites`, the list that images and sounds use too.

To stop all of it, turn off `json.schemaDownload.enable`. To make one site ask, set it to `false` in `json.schemaDownload.trustedDomains`.

**What the site learns:** the address of the schema as written in the file or the aui file, your IP address and the time. No cookies, no name of your file and nothing else from it are sent ([`fetch-schema.ts`](../packages/node/src/fetch-schema.ts), `fetch-schema.spec.ts`).

- **A redirect is checked by the same rule** as the first address, and stops at a site you haven't allowed.
- **The files a schema refers to follow the same rule.** A schema from the web can't read files on your machine.
- **Private addresses are refused**, and so is any address without HTTPS, unless VS Code's settings trust it. An internal server with a host name can load, once you agree to its name.
- **A copy is kept** in the extension's storage. The site is asked for a newer one after two days ([`web-schemas.ts`](../apps/vscode/src/web-schemas.ts), `web-schemas.spec.ts`).

### Untrusted workspaces

They are supported, because the extension runs nothing from the workspace. No schema loads from the web in one. A workspace's CSS styles the preview, and what it names on the web follows the same rule as media.

## The Orca plugin

It is declared in [`apps/orca/plugin-source.json`](../apps/orca/plugin-source.json) as `sandboxed-ui`: only its own page, in a frame Orca isolates, with no Node process.

- **Reads:** the content of the file you open with it, and the extension of one that isn't text. Orca never gives it the file's name, its path or anything beside it.
- **Writes:** a value you change, into the open tab's text. Orca saves the file when you save the tab. The plugin's own storage in Orca (`storage:own`) keeps the toolbar's picks and the version What's new last showed.
- **Network:** none. Orca's frame allows only the plugin's own files and local data, so web media never loads, and the plugin doesn't offer to load it.
- **Links:** a web or mail link you click opens in your browser through Orca, which asks first for a site you haven't allowed.
- **Approval:** Orca shows this access and asks before it loads the plugin, and again when a new version asks for more.

## The DeepSeek Harness plugin

It is declared in [`apps/dsh/package.json`](../apps/dsh/package.json) and has two halves. One shows the viewer in the page. The other reads and writes files in DeepSeek Harness's own process, and answers only the owner ([`host.ts`](../apps/dsh/src/host.ts), `host-files.spec.ts`).

- **Reads:** the files you open and the files beside them, within the Session's workspace. A file from outside the workspace, or opened through a link that leads outside, is held to its own folder. A path or a link in a document that leads out of these is refused ([`host-files.ts`](../apps/dsh/src/host-files.ts), `host-paths.spec.ts`).
- **Writes:** a value you change, at once. The aui file when you use **Save view** or rename a column, and on every change of the view while **Save view changes automatically** is on. DeepSeek Harness's file policy for the Session must allow it, and the conversation must be running. A file that changed since it was read is never overwritten unseen.
- **Exports:** a page or another file you export goes out as a download, not through the file service. It may hold files below the document's folder that the document shows or links to.
- **Storage:** the toolbar's settings, in the page's browser storage.
- **Network:** none of its own. Web media follows [the rule above](#why-media-may-come-from-https).

## The browser extension

It shows the data a website loads, in the side panel or a DevTools tab. The manifest is [`apps/chrome/public/manifest.json`](../apps/chrome/public/manifest.json).

**Installing it grants no site.** The manifest has no `host_permissions` and no `content_scripts`, and doesn't ask for `tabs`. [`capture.spec.ts`](../apps/chrome/src/capture.spec.ts) fails the build if that changes, or if it asks for a permission not listed here.

| Permission                                      | What for                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `activeTab`                                     | A click on the toolbar button or the menu item lends the extension that one tab, until it leaves the site          |
| `contextMenus`                                  | **Show in Arbitrary UI…** in a web page's right-click menu                                                         |
| `scripting`                                     | Putting its page scripts into a lent tab, and registering two of them for sites you granted                        |
| `sidePanel`                                     | Its view                                                                                                           |
| `storage`                                       | Which tabs have a panel watching them, and the version last shown in What's new with its setting. No captured data |
| `optional_host_permissions`: every http(s) site | Asked for only when you pick it, one site or all                                                                   |

A page is read only after one of these:

1. **You click the toolbar button, or Show in Arbitrary UI…** This lends the extension that tab. Nothing carries over once the tab leaves the site.
2. **You click Reload to capture.** The browser asks you to allow that one site. From then on, the scripts run in each of its pages. **Turn off** takes it back.
3. **You turn on On for every site.** The browser asks for every site.

Until then, no script of the extension's is in any page. A compromised update could reach the sites you granted, not every site.

### What it does inside a page

A script wraps the page's `fetch` and XHR, and copies each JSON, TOML, CSV or XML response as the page receives it ([`hook.js`](../apps/chrome/public/hook.js)). The page still gets its responses unchanged. For the panel, the extension also reads ([`relay.js`](../apps/chrome/public/relay.js)):

- the text of a tab that shows a file instead of a page
- the JSON blocks a page's HTML holds
- its title, meta tags, links and language

**It reads what responses hold only while a panel watches the tab.** With the panel closed, it notes only which ones loaded. At the start of a page, the script doesn't know yet whether a panel watches. A response that arrives then waits unread until it does.

**The copies stay in the tab's memory and the panel**, up to 40 responses and 32 MB. They are never written to disk or sent anywhere. **Open in app** passes the one you pick to a tab of the web app, through no server.

The script that copies runs among the page's own scripts. So the page can see it, and can put fake entries into its own list. The extension takes only well-formed messages, so a fake one breaks nothing else (`capture.spec.ts`).

**Show in Arbitrary UI…** puts in one more script, on that tab and only then ([`pick.js`](../apps/chrome/public/pick.js)). It takes the text you selected, or the block you click. The page doesn't see that click, nor this script.

### DevTools-only build

`npm run build:extension:devtools` builds the DevTools tab alone, for a company whose review allows no extension that can read a page. Its manifest asks for nothing. It reads DevTools' own network log, while DevTools is open. It isn't in the Chrome Web Store: you build it from source and load it unpacked.

## The command line

[The command line](cli.md) reads the file you name and the files beside it, and makes no requests.

**A file made to keep it busy doesn't hold up a script forever.** A query in a folder's `aui.json`, or a small markdown file, can be written to take hours. A command stops after 60 seconds of work, unless `--time-limit` says otherwise, and leaves no file half written ([`time-limit.ts`](../apps/cli/src/time-limit.ts), `time-limit.spec.ts`). The limit is for each run, so a script over many files can take that long for each.

### In an agent's chat

[`arbitrary-ui mcp`](chat.md) runs on your machine, started by your chat app, and talks to that app alone, over stdin and stdout.

- **Reads:** a file the agent names, the files beside it, the images and files a document names, and a file whose link you click. Those come only from the document's git repository, or from its own folder where there is none ([`shown-files.ts`](../apps/cli/src/shown-files.ts), `shown-files.spec.ts`). It gives the content to the page in the chat, not to the agent ([`mcp.ts`](../apps/cli/src/mcp.ts), `mcp.spec.ts`). The page passes through the chat app, which may keep it in the chat's history.
- **Tells the agent:** the file's name, the path of a file you open with a link, and the values you changed and saved. A column you renamed is told with its old and new name, and that its aui file has the new one. In a file with [masks](aui-file.md#what-a-field-is-called-and-whether-it-shows), only which lines changed, and whether its aui file did. It's only the lines too where an aui file that applies to the file doesn't read, as its masks aren't known.
- **Writes:** only when you save. Your changes go into the file shown. What keeps the view goes into aui files, Arbitrary UI's own files for how data shows: a column or data block you rename keeps the options in the file's own aui file, for example. The page can't name a file to write, and a file that changed since it was read is never overwritten unseen ([`shown-files.ts`](../apps/cli/src/shown-files.ts), `shown-files.spec.ts`).
- **Storage:** which file each view shows, by path, in your user's cache folder, for a month.
- **Network:** none of its own. `npx`, which starts it in the setup we give, asks npm for the newest version each time. To have it ask nothing, install a version with `npm install -g arbitrary-ui` and set up the command `arbitrary-ui mcp`.

> [!WARNING]
> This keeps nothing from the agent that it can read by itself. An agent with access to your files can open the same file, masks or not.

## What the hosting provider sees

Cloudflare Pages serves the hosted web app, from https://ui.arbitrary.one/app.

Like the host of any website, Cloudflare sees each request for the app's files: the IP address, the browser, the time and the path. The app requests nothing more while you open and read files, beyond parts of its own code it hasn't loaded yet.

Cloudflare normally asks browsers to report failed requests to it. A rule on the domain removes the headers that do that (`NEL`, `Report-To`). The same app at `arbitrary-ui.pages.dev` still carries them, so use the address above.

**Self-hosting** takes the provider out of the picture. It needs a commercial license ([licensing](https://ui.arbitrary.one/business#licensing)).

- `npm run build` writes the whole app as static files to `apps/web/build/`. Any static file server will do.
- The CSP is in the page itself. Serve the headers in `apps/web/build/_headers` too, to add `frame-ancestors 'none'` and the others above.

## What ships

Every build of the web app, the extensions, the command line and the plugins runs [`scripts/licenses.ts`](../scripts/licenses.ts). It writes beside the output:

- `THIRD-PARTY-NOTICES.txt`: every third-party package in the build, with its version and license text.
- `sbom.cdx.json`: a CycloneDX software bill of materials of exactly what that build ships.
- `LICENSE.md`: the product's own license.

A package whose license isn't on the script's allowlist fails the build. The list holds permissive licenses (such as MIT, BSD and Apache 2.0). Copyleft and non-commercial ones are not on it.

Every workflow installs the versions a lockfile names, with dependencies' install scripts off, so none of those runs on a runner that can publish. The Open VSX publisher has [a lockfile of its own](../.github/ovsx/package-lock.json). A dependency's code still runs when the build or a publishing tool loads it.

## License

Arbitrary UI is source-available. Using the official builds is free for everyone, companies included. A company that hosts its own copy or builds the viewer into its own tools needs a license. The terms are in [LICENSE.md](../LICENSE.md), and what a license covers is on [the licensing page](https://ui.arbitrary.one/business#licensing).
