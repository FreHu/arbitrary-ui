# Embedding

Say a company shows its customers JSON, in a webhook inspector, an API console or an admin panel. Under an agreement for building Arbitrary UI into a product ([licensing](https://ui.arbitrary.one/business#licensing)), it can put Arbitrary UI's view inside its own page. This doc says how, and how to put the company's own name under the view. [The In your own page example](https://ui.arbitrary.one/app?example=in-your-own-page) shows the setup and what it draws.

## The `<arbitrary-ui>` tag

You need one script and one tag. They work in any page, whatever framework it is built with (React, Angular, Vue, plain HTML):

```html
<script
	type="module"
	src="arbitrary-ui.js"
></script>
<arbitrary-ui
	id="view"
	theme="paper"
	lang="en"
	brand="Acme Inspector"
	brand-link="https://acme.example/"
></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.options = { status: { format: 'chip', tones: { paid: 'good' } } };
	view.text = responseBody;
</script>
```

The script is `apps/element/build/arbitrary-ui.js`, built by `npm run build:element`. Keep the `chunks/` and `assets/` folders beside it.

- What only some data needs, such as the math renderer, loads from `chunks/` when a document needs it.
- The fonts are files in `assets/`. The browser fetches only the alphabets a page uses, and none when you set fonts of your own ([below](#styles)).
- Serve `chunks/` and `assets/` with `Cache-Control: public, max-age=31536000, immutable`. Their names change with every build, so a browser never needs to ask again.

The tag takes the data you set before its script ran, so your own scripts can run first.

The demo page beside it embeds the tag in a page with hostile styles.

### Properties

Set properties from script. The data never goes in an attribute, because 20 MB of markup is wrong.

| Property      | What it takes                                                                                                                                                                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`        | The document's text: JSON, JSONC, YAML, CSV, NDJSON, a log. TOML or markdown when `name` ends in `.toml` or `.md`                                                                                                                                                                                                                               |
| `value`       | Data already read (`await response.json()`), shown as it is. Setting it clears `text`, and the other way round                                                                                                                                                                                                                                  |
| `name`        | The file's name, when there is one. `notes.md` reads as markdown                                                                                                                                                                                                                                                                                |
| `options`     | The options an aui file holds, as an object or its JSON text ([aui-file.md](aui-file.md)). Labels may be worded per language, and the tag's `lang` picks one. A mistake is logged to the console                                                                                                                                                |
| `css`         | CSS for the view, as a data file's own CSS: nested under `.au-root` ([css.md](css.md#custom-css)). A theme file of your own goes here too ([writing a theme](css.md#writing-a-theme)); it applies over the `theme` attribute's                                                                                                                  |
| `brand`       | The line under the document: `{ text, link }`, or `false` ([below](#the-line-under-the-document)). The attributes win over it                                                                                                                                                                                                                   |
| `localFile`   | A function `(path) => Promise<Blob \| undefined>` that reads a file by its path. Set it before `text`. See below                                                                                                                                                                                                                                |
| `schema`      | The data's JSON Schema, as an object or its JSON text. Values that break it are flagged, and its titles, descriptions and formats show as options would                                                                                                                                                                                         |
| `schemaFiles` | The files the schema's `$ref`s reach: their JSON text by path from the schema, `{ "defs/money.json": "…" }`                                                                                                                                                                                                                                     |
| `files`       | Several files to compare, `[{ name, text }]`, as the app compares files opened together: `en.json` and `cs.json` side by side. An aui file among them holds the comparison's options; `options` applies over it. One file with its aui file shows as that file, read by its name (`notes.md` as markdown). Setting it clears `text` and `value` |

Setting `text` again under the same `name` is an edit: text that doesn't read keeps the last document that did up, faded, with why above it. A new `name`, `value` or `files` is a new document, and text of it that doesn't read shows nothing of the one before.

`localFile` is for data and markdown that name sounds and images beside them, and for the files a markdown file embeds.

- It gets the path as written, including `..` and a leading `/` (from the folder's root).
- A path outside the folder is refused.

### Attributes

Attributes hold small settings in the markup. Changing one updates the view. Tables page as they do in the app; `pageSize` and `pager` in `options` change that, on `$` for every table.

| Attribute                         | Values                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`                           | `slate`, `color-blind-safe`, `paper`, `nord`, `raw`, `terminal`. Unset: `slate`                                                                                                                         |
| `dark`, `light`                   | Present: that one. Unset: as the reader's device is set                                                                                                                                                 |
| `lang`                            | The UI's language: `en`, `cs`, `sk`, `uk`. Unset: the page's, else the browser's                                                                                                                        |
| `locale`                          | Numbers and dates in this locale. Unset: the reader's                                                                                                                                                   |
| `time-zone`                       | Times in this zone (`Europe/Prague`). Unset: the reader's                                                                                                                                               |
| `dates`                           | `relative`: "3 days ago". Unset: the date, in the reader's format                                                                                                                                       |
| `keys`                            | `names`: field names as written (`unit_price`). Unset: as headings (Unit price)                                                                                                                         |
| `fonts`                           | `system`: the reader's own fonts. Unset: Inter and JetBrains Mono                                                                                                                                       |
| `text-size`                       | `small`, `large`, `larger`. Unset: the page's own size                                                                                                                                                  |
| `page-width`                      | `full`: a markdown page runs across the element. Unset: its text and tables keep to a column in the middle                                                                                              |
| `view`                            | `outline`: the data as a tree; `structure`: its structure, as boxes and lines. Unset: the preview                                                                                                       |
| `missing`                         | Words that mean no value in a column of numbers or dates, separated by spaces: `NULL NA`. Unset: the usual ones                                                                                         |
| `web-media`                       | Sites whose images and sounds load without asking, as a Content Security Policy writes them (`cdn.example.com *.example.org`); `on` or `*` for every site. The reader is asked about the rest each time |
| `brand`, `brand-link`, `no-brand` | The line under the document ([below](#the-line-under-the-document))                                                                                                                                     |
| `license-key`                     | The license key the brand attributes need ([below](#a-license-key)). Also the `licenseKey` property                                                                                                     |

For a theme picker of your own, `customElements.get('arbitrary-ui').themes` lists the built-in themes: each `name` (what `theme` takes), `label`, `description`, and `meets`: the standards it meets, `aa-contrast` (WCAG 2.2 AA contrast) and `color-vision` (meanings stay apart for color-blind readers). A page that claims AA itself sets a theme that meets `aa-contrast`.

### Methods

Your own editor beside the tag can bring a value into view as its cursor moves:

- `reveal(path, file)` brings the value at `path` into view, such as `[1, "sku"]`. With `files`, `file` names the file the path is in, as `show-in-source` names it.
- `revealAt(offset)` brings the value at a place in `text` into view, counted in characters from its start.

Either works right after you set the document. Call them once the tag is defined: `await customElements.whenDefined('arbitrary-ui')`.

### Events

An Alt+click on a value fires `show-in-source`, which bubbles out of the tag. Its `detail` holds:

- `range`: where the value sits in `text`, as `{ start, end }`. It is unset for a value the text doesn't have, such as a column the options add.
- `path`: the value's keys and indexes, such as `[1, "sku"]`.
- `file`: with `files`, the file the value is in, and `path` is its place in that file. There is no `range` then. An item of a comparison is in every file, so it has a `path` alone.

### Styles

The tag draws in a **shadow root**: a private part of the page. The page's styles don't reach into it, and the viewer's styles don't leak out of it.

- A page's `table { … }` rule or CSS reset can't break the view.
- The viewer's own styles can't restyle the page.
- Properties that inherit, such as font, color and letter spacing, would cross into the shadow root through the tag. The view resets them and starts from its own.
- Fonts (`@font-face`, for Inter and JetBrains Mono) only count in the document, so the tag adds them there once. They style nothing on the page. A family the page already declares (`Inter Variable`, `JetBrains Mono Variable`) is left to the page's own faces, so the browser fetches those files once.
- Your own fonts: declare them in your page's stylesheet, then name them in the `css` property: `& { --font-sans: 'Acme Sans', sans-serif; --font-mono: 'Acme Mono', monospace; }`. The tag's own font files are then never fetched. `fonts="system"` uses the reader's system fonts.
- Light or dark is set on the tag's own element inside the shadow root. The page's `<html>` keeps its own `data-color-scheme`.
- The page can style the tag's box (`arbitrary-ui { border: … }`) and the line under the document (`arbitrary-ui::part(brand)`), but nothing inside. The tag is a block unless the page says otherwise.

### What the page's security policy must allow

The view fetches nothing from elsewhere: only its own chunks and fonts, from where its script is. Under a Content Security Policy, the page needs this beside the script itself:

```
style-src 'unsafe-inline'; font-src 'self'; img-src data: blob:; worker-src blob:
```

- `script-src` and `font-src` name where the tag's folder is: `'self'` when you host it, the CDN's address when you load it from one.

- `style-src 'unsafe-inline'` is needed because the viewer writes styles into the shadow root as it shows. These are the theme, the `css` property, and components' own styles.
- `worker-src blob:` is needed because some work runs in workers carried inside the script: search, JSONPath selection, the schema check and a song's quality check.

Data that links to media on the web asks the reader before loading it, unless `web-media` names its site. To allow them, add `https:` to `img-src` and `media-src`.

### Not yet

- **One language for every tag on a page.** The UI's language is the page's. Two tags with different `lang` both show in whichever was set last.
- **No `src` attribute.** The tag doesn't fetch, because the page already has the data in hand.
- **Not from a page opened from disk.** Browsers don't load module scripts from `file://`. Serve the page, even from a local server.
- **The question before media from the web loads sits in the page's body.** It is outside the shadow root, where the viewer's styles don't reach it.

## From script: `mountViewer`

A page that bundles the viewer packages itself calls `mountViewer(element, doc, host)` from `@arbitrary-ui/viewer/mount.svelte.ts`. It returns `update`, `reveal`, `revealAt` and `destroy`. A Svelte app renders `Viewer.svelte` instead.

The host brings the stylesheet (`@arbitrary-ui/shipped/layout.css`).

Given an element inside a shadow root, the viewer sets the color scheme on that element and writes its styles inside the root. The stylesheet's `:root` then has to become that element, as `apps/element/src/styles.ts` does for the tag.

## The line under the document

A small line under the document names what shows it. By default it says **Arbitrary UI** and links to the Arbitrary UI site. Under a license key it names the licensee instead: **Arbitrary UI · Acme Inc.**. A licensee can put its own name and link there, or no line at all.

It is a setting of the host, the page or app that shows the view. It is never an option in the aui file, because the aui file lives beside the data, where anyone who has the data file can change them.

| Host                                | Shows the line | How to set it                                                                                                                                                 |
| ----------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An exported page (Export)           | yes            | Arbitrary UI's name and link                                                                                                                                  |
| `arbitrary-ui export`               | yes            | `--brand "Acme Inspector" --brand-link https://acme.example/`, or `--no-brand`, with a valid license key ([cli.md](cli.md#a-license-key-for-the-brand-flags)) |
| `<arbitrary-ui>`                    | yes            | `brand="Acme Inspector" brand-link="https://acme.example/"`, `no-brand`, or the `brand` property, with a valid `license-key` ([below](#a-license-key))        |
| `mountViewer`                       | yes            | `brand` in the document: `{ text, link }`, or `false`, with a valid `licenseKey` beside it ([below](#a-license-key))                                          |
| The web app                         | no             | Its header already shows its name                                                                                                                             |
| The VS Code preview                 | no             | The reader installed the extension by its name and opened the preview from its command                                                                        |
| The Chrome side panel, DevTools tab | no             | Chrome shows the extension's name and icon above the panel and on the tab                                                                                     |

```ts
mountViewer(element, {
	text,
	auiOptions: {},
	format: {},
	theme: '',
	css: '',
	language: 'en',
	brand: { text: 'Acme Inspector', link: 'https://acme.example/' }, // or false
	licenseKey: 'aui1.eyJsaWNlbnNlZSI6…'
});
```

- A link that isn't `http:` or `https:` shows as plain text.
- Blank text shows no line, as `false` does.
- The line isn't printed. Paper already carries the line naming the file and when it was printed, and a link on paper can't be followed.
- It sits outside `.au-root`, so the data's CSS, which is nested under `.au-root`, can't hide it.
- The host's own stylesheet restyles it with the `.au-brand` hook ([css.md](css.md#custom-css)). A page around the tag uses `arbitrary-ui::part(brand)`.

### A license key

The brand options take effect only with a valid license key:

- **On the tag**, `brand`, `brand-link` and `no-brand`, with the key in `license-key` (or the `licenseKey` property).
- **In `mountViewer`**, `brand`, with the key in the document's `licenseKey`. A `licensee` in the document comes from the key alone.
- **On the command line**, the brand flags, with the key where [cli.md](cli.md#a-license-key-for-the-brand-flags) says.

What the key allows depends on its license:

| License     | The brand options                                                         |
| ----------- | ------------------------------------------------------------------------- |
| none        | change nothing: the line stays **Arbitrary UI**                           |
| Company     | your own name and link, or no line                                        |
| Embedded    | your own name, with **Arbitrary UI** beside it; the line can't be dropped |
| White-label | your own name and link, or no line                                        |

- **Checked where it runs.** The tag, `mountViewer` and the command line check the key's signature themselves. None makes a request.
- **Ignored options say so.** When the key doesn't allow what the options ask, the console says why, once; the command line says it on stderr.
- **An expired key** counts as no key. The view keeps working.
- **A key names its sites.** Embedded and White-label keys list the hosts the tag and `mountViewer` may run on, such as `acme.example`, or `*.acme.example` for its subdomains.
  - On any other host the key counts as none, and the console says so.
  - Your own machine (`localhost`) and pages opened from disk always pass.
  - Anyone can read the key in your page's source. On someone else's site it does nothing.
  - Ask for a new key when you add a domain.

```html
<arbitrary-ui
	license-key="aui1.eyJsaWNlbnNlZSI6…"
	brand="Acme Inspector"
	brand-link="https://acme.example/"
></arbitrary-ui>
```
