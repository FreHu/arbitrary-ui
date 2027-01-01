# Embedding

You can show data in your own page with the `<arbitrary-ui>` tag: in a webhook inspector, an API console or an admin panel. Building it into a product needs [a license](https://ui.arbitrary.one/business#licensing). [The In your own page example](https://ui.arbitrary.one/app?example=in-your-own-page) shows it working.

## The `<arbitrary-ui>` tag

You need one script and one tag, whatever framework your page uses:

```html
<script
	type="module"
	src="arbitrary-ui.js"
></script>
<arbitrary-ui
	id="view"
	theme="paper"
	lang="en"
></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.options = { status: { format: 'chip', tones: { paid: 'good' } } };
	view.text = responseBody;
</script>
```

1. Build the script with `npm run build:element`. It writes `apps/element/build/`.
2. Host `arbitrary-ui.js` with the `chunks/` and `assets/` folders beside it.
3. Serve `chunks/` and `assets/` with `Cache-Control: public, max-age=31536000, immutable`. Their names change with every build.

- **You can set the data before the script has loaded.** The tag takes it over.
- **The tag doesn't fetch your data.** There is no `src`: hand it the text or the value.
- **It doesn't work in a page opened from disk.** Browsers don't load module scripts from `file://`.
- **All tags on a page share one language**, the `lang` set last.

`npm run demo:element` serves a demo page.

### Properties

Set these from script.

| Property      | What it takes                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`        | The document's text: JSON, JSONC, YAML, XML, CSV, TSV, NDJSON, a log or TOML. Set `name` too for markdown (`.md`), and for TOML without a table (`.toml`) |
| `value`       | Data already read, such as `await response.json()`                                                                                                        |
| `files`       | Several files to compare: `[{ name, text }]`. An aui file among them holds the comparison's options                                                       |
| `name`        | The file's name, such as `notes.md`                                                                                                                       |
| `options`     | The options of an aui file, as an object or JSON text ([aui-file.md](aui-file.md)). Mistakes are logged to the console                                    |
| `css`         | CSS for the view ([css.md](css.md#custom-css)), or a theme of your own ([css.md](css.md#writing-a-theme))                                                 |
| `schema`      | The data's JSON Schema, as an object or JSON text. Values that break it are flagged                                                                       |
| `schemaFiles` | The files the schema's `$ref`s reach, as JSON text by path: `{ "defs/money.json": "…" }`                                                                  |
| `localFile`   | A function `(path) => Promise<Blob \| undefined>` that reads a file the data names ([below](#files-the-data-names)). Set it before the data               |
| `brand`       | The line under the document: `{ text, link }`, or `false` ([below](#the-line-under-the-document))                                                         |
| `licenseKey`  | The license key `brand` needs ([below](#a-license-key))                                                                                                   |

- **`text`, `value` and `files` replace each other.** Setting one clears the other two.
- **Setting `text` again is an edit** as long as `name` is the same. While the new text doesn't read, the last good view stays, faded, under the error. Change `name` to show another document.
- **Name each document when you show different ones in the same tag.** Under one `name`, or none, new data keeps the reader's sort, filters and hidden columns.

### Files the data names

Data and markdown can name images, sounds and files to embed. To show them, set `localFile`. It gets the path from the document's folder: `img/../logo.png` and `/logo.png` both come as `logo.png`. The tag never asks for a path outside that folder.

### Attributes

| Attribute                         | Values                                                                                                                                                        | Unset                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `theme`                           | `slate`, `color-blind-safe`, `paper`, `nord`, `raw`, `terminal`                                                                                               | `slate`                        |
| `dark`, `light`                   | present: that one                                                                                                                                             | as the reader's device is set  |
| `lang`                            | the UI's language: `en`, `cs`, `sk`, `uk`                                                                                                                     | the page's, else the browser's |
| `locale`                          | how numbers and dates read, such as `de`                                                                                                                      | the reader's                   |
| `time-zone`                       | such as `Europe/Prague`                                                                                                                                       | the reader's                   |
| `dates`                           | `relative`: "3 days ago"                                                                                                                                      | the date                       |
| `keys`                            | `names`: field names as written (`unit_price`)                                                                                                                | as headings (Unit price)       |
| `fonts`                           | `system`: the reader's own fonts                                                                                                                              | Inter and JetBrains Mono       |
| `text-size`                       | `small`, `large`, `larger`                                                                                                                                    | the page's own size            |
| `page-width`                      | `full`: a markdown page fills the element                                                                                                                     | a column in the middle         |
| `view`                            | `outline`: the data as a tree. `structure`: its structure as a diagram, or the files a markdown file links to                                                                                        | the preview                    |
| `missing`                         | words that mean no value among numbers or dates, separated by spaces: `NULL NA`                                                                               | the usual ones                 |
| `web-media`                       | sites whose images and sounds load without asking: `cdn.example.com *.example.org`. `on` for every site. An address a formula builds from the data still asks | the reader is asked            |
| `brand`, `brand-link`, `no-brand` | the line under the document ([below](#the-line-under-the-document)). They win over the `brand` property                                                       | Arbitrary UI                   |
| `license-key`                     | the license key the brand attributes need ([below](#a-license-key))                                                                                           | none                           |

For a theme picker, `customElements.get('arbitrary-ui').themes` lists each theme's `name`, `label` and `description`. Its `meets` lists the standards it meets: `aa-contrast` (WCAG 2.2 AA) and `color-vision`. If your page claims AA, set a theme that meets `aa-contrast`.

### Methods

Use these to follow the cursor of an editor beside the tag. Call them after `await customElements.whenDefined('arbitrary-ui')`.

- **`reveal(path, file)`** brings a value into view, such as `[1, "sku"]`. `file` names one of `files`.
- **`revealAt(offset)`** does it by a place in `text`, in characters from its start.

### Events

An Alt+click on a value fires `show-in-source`, which bubbles. Its `detail` has:

- **`path`**: the value's keys and indexes, such as `[1, "sku"]`
- **`range`**: where it is in `text`, as `{ start, end }`. Unset for a value the text doesn't have, such as a computed column, and with `files`.
- **`file`**: with `files`, the file the value is in. Unset for an item of a comparison, which is in every file.

### Styles

The tag draws in a shadow root, so your page's CSS doesn't change the view, and the view's CSS doesn't change your page.

- **From your page** you can style only the tag's box (`arbitrary-ui { border: … }`) and the line under the document (`arbitrary-ui::part(brand)`).
- **Inside the view**, use the `css` property.
- **For your own fonts**, declare them in your page's stylesheet. Then name them in `css`: `& { --font-sans: 'Acme Sans', sans-serif; --font-mono: 'Acme Mono', monospace; }`

### What the page's security policy must allow

Beside the script itself, a Content Security Policy needs:

```
style-src 'unsafe-inline'; font-src 'self'; img-src data: blob:; worker-src blob:
```

- `script-src` and `font-src` name where you host the tag's folder: `'self'`, or the CDN's address.
- Before each release, [`check-element-policy.ts`](../scripts/check-element-policy.ts) shows documents in the tag under this policy, and fails if the browser refuses anything.
- For images and sounds from the web, add `https:` to `img-src` and `media-src`.

## From script: `mountViewer`

If you bundle the viewer's packages yourself, call `mountViewer` instead of using the tag:

```ts
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import '@arbitrary-ui/shipped/layout.css';

const view = mountViewer(element, {
	text,
	auiOptions: {},
	format: {},
	theme: '',
	css: '', // the CSS that came with the data; your own goes in hostCss
	language: 'en',
	brand: { text: 'Acme Inspector', link: 'https://acme.example/' }, // or false
	licenseKey: 'aui1.eyJsaWNlbnNlZSI6…'
});
view.update({ text: newText });
```

It returns `update`, `reveal`, `revealAt`, `heading` and `destroy`. In a Svelte app, render `Viewer.svelte`.

In a shadow root of your own, the stylesheet's `:root` has to become your element. `apps/element/src/styles.ts` shows how.

Hosts built in this repository show a file through `PreviewPage` (`packages/viewer/src/preview-page/page.ts`), which draws no line under the document.

## The line under the document

A small line under the view says **Arbitrary UI** and links to its site. With a license key it names you too: **Arbitrary UI · Acme Inc.** You can change it in three places:

| Where                 | How                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `<arbitrary-ui>`      | `brand="Acme Inspector" brand-link="https://acme.example/"`, or `no-brand`                                                          |
| `mountViewer`         | `brand: { text, link }`, or `false`                                                                                                 |
| `arbitrary-ui export` | `--brand "Acme Inspector" --brand-link https://acme.example/`, or `--no-brand` ([cli.md](cli.md#a-license-key-for-the-brand-flags)) |

To restyle it, use `arbitrary-ui::part(brand)`, or the `.au-brand` class with `mountViewer`.

### A license key

Changing the line takes a valid license key:

```html
<arbitrary-ui
	license-key="aui1.eyJsaWNlbnNlZSI6…"
	brand="Acme Inspector"
	brand-link="https://acme.example/"
></arbitrary-ui>
```

| License     | What you may show                                                         |
| ----------- | ------------------------------------------------------------------------- |
| none        | **Arbitrary UI**                                                          |
| Company     | your own name and link, or no line                                        |
| Embedded    | your own name, with **Arbitrary UI** beside it. The line can't be dropped |
| White-label | your own name and link, or no line                                        |

- **When the line doesn't change**, the console says why.
- **An expired key** counts as no key. The view keeps working.
- **A key can be bound to your sites**, such as `acme.example` or `*.acme.example`. Ask for a new one when you add a domain. `localhost` always works.
- **The key is visible in your page's source.** Bound to your sites, it does nothing on anyone else's.
- **It is checked in the browser**, with no request.
