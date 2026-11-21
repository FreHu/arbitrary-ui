# Embedding

A company shows its customers JSON: a webhook inspector, an API console, an admin panel. Under an agreement for building Arbitrary UI into a product ([LICENSING.md](../LICENSING.md#what-a-commercial-license-covers)) it puts Arbitrary UI's view inside its own page. This is how, and how to put its own name under the view.

## The `<arbitrary-ui>` tag

One script and one tag, in any page, whatever framework it is built with (React, Angular, Vue, plain HTML):

```html
<script src="arbitrary-ui.js"></script>
<arbitrary-ui
	id="view"
	theme="paper"
	lang="en"
	brand="Acme Inspector"
	brand-link="https://acme.example/"
></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.hints = { status: { format: 'chip', tones: { paid: 'good' } } };
	view.text = responseBody;
</script>
```

The script is `apps/element/build/arbitrary-ui.js` (`npm run build:element`); the demo page beside it embeds the tag in a page with hostile styles.

**Properties**, set from script. The data never goes in an attribute: 20 MB of markup is wrong.

| Property    | What it takes                                                                                                                                                                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`      | The document's text: JSON, JSONC, YAML, CSV, NDJSON, a log; markdown with a `.md` `name`                                                                                                                                                                                                                                                        |
| `value`     | Data already read (`await response.json()`), shown as it is; setting it clears `text`, and the other way round                                                                                                                                                                                                                                  |
| `name`      | The file's name, when there is one: `notes.md` reads as markdown                                                                                                                                                                                                                                                                                |
| `hints`     | Hints as a hints file holds them, an object or its JSON text ([customizing.md](customizing.md#hints)); a mistake is logged to the console                                                                                                                                                                                                       |
| `css`       | CSS for the view, as a data file's own: nested under `.au-root` ([customizing.md](customizing.md#custom-css))                                                                                                                                                                                                                                   |
| `brand`     | The line under the document: `{ text, link }`, or `false` (below); the attributes win over it                                                                                                                                                                                                                                                   |
| `localFile` | A function `(path) => Promise<Blob \| undefined>` reading a file by its path from the document as the data writes it, for data and markdown that name sounds and images beside it: `..` and a leading `/` (from the folder's root) included, resolved with core's `folderPath`, which refuses what lies out of the folder. Set it before `text` |

**Attributes**, small settings in the markup. Changing one updates the view.

| Attribute                         | Values                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `theme`                           | `colour-blind-safe`, `paper`, `nord`, `raw`, `terminal`; unset, the default look |
| `mode`                            | `light`, `dark`; unset, the reader's                                             |
| `lang`                            | The UI's language: `en`, `cs`, `sk`, `uk`; unset, the page's, else the browser's |
| `locale`                          | Numbers and dates in this locale; unset, the reader's                            |
| `time-zone`                       | Times in this zone (`Europe/Prague`); unset, the reader's                        |
| `fonts`                           | `system`: the reader's own fonts; unset, Inter and JetBrains Mono                |
| `brand`, `brand-link`, `no-brand` | The line under the document (below)                                              |

**Events.** An Alt+click on a value fires `show-in-source` (bubbling out of the tag) with `detail.range`, where the value sits in `text` (`{ start, end }`; unset for a value the text doesn't have, such as a column the hints add), and `detail.path`, its keys and indexes (`[1, "sku"]`).

### Styles

The tag draws in a **shadow root**: a private part of the page that the page's styles don't reach and the viewer's styles don't leave. A page's `table { … }` rule or CSS reset can't break the view, and the viewer's own reset (`reset.css`, which restyles every element it reaches; see [styling.md](styling.md)) can't restyle the page.

- Properties that inherit (font, colour, letter spacing) would cross into the shadow root through the tag; the view resets them and starts from its own.
- The fonts (`@font-face`, for Inter and JetBrains Mono) only count in the document, so the tag adds them there once. They style nothing on the page; a page that declares its own `Inter Variable` font shares the name.
- Light or dark is set on the tag's own element inside the shadow root: the page's `<html>` keeps its own `data-theme`.
- The page styles the tag's box (`arbitrary-ui { border: … }`; it is a block unless the page says otherwise) and the line under the document (`arbitrary-ui::part(brand)`), nothing inside.

### What the page's security policy must allow

The view fetches nothing. Under a Content Security Policy the page needs, beside the script itself:

```
style-src 'unsafe-inline'; font-src data:; img-src data: blob:; worker-src blob:
```

`style-src 'unsafe-inline'` because the viewer writes styles into the shadow root as it shows (the theme, the `css` property, components' own); `worker-src blob:` because search, JSONPath selection, the schema check and a song's quality check run in workers carried inside the script. Data that links images or sounds on the web asks the reader before loading them; to allow them, add `https:` to `img-src` and `media-src`.

### Not yet

- One language for every tag on a page: the UI's language is the page's, so two tags with different `lang` show both in whichever was set last.
- No `src` attribute: the tag doesn't fetch. The page already has the data in hand.
- A sound from the web asks in a dialog placed in the page's body, outside the shadow root, where the viewer's styles don't reach it.

## From script: `mountViewer`

A page that bundles the viewer packages itself calls `mountViewer(element, doc, host)` (`@arbitrary-ui/viewer/mount.svelte.ts`), which returns `update`, `reveal`, `revealAt` and `destroy`; a Svelte app renders `Viewer.svelte`. The stylesheet is the host's to bring (`@arbitrary-ui/shipped/layout.css`). Given an element inside a shadow root, the viewer sets the colour scheme on that element and writes its styles inside the root; the stylesheet's `:root` then has to become that element, as `apps/element/src/styles.ts` does for the tag.

## The line under the document

Under the document, small, a line names what shows it: by default **Arbitrary UI**, linking to the web app. A licensee puts its own name and link there, or none.

It is a setting of the host, the page or app that shows the view, never a hint: hints live beside the data, where anyone who has the data file can change them.

| Host                                | Shows the line | How to set it                                                                                     |
| ----------------------------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| An exported page (Export)           | yes            | Arbitrary UI's name and link                                                                      |
| `arbitrary-ui export`               | yes            | `--brand "Acme Inspector" --brand-link https://acme.example/`, or `--no-brand` ([cli.md](cli.md)) |
| `<arbitrary-ui>`                    | yes            | `brand="Acme Inspector" brand-link="https://acme.example/"`, `no-brand`, or the `brand` property  |
| `mountViewer`, `Viewer.svelte`      | yes            | `brand` in the document: `{ text, link }`, or `false`                                             |
| The web app                         | no             | Its header already shows its name                                                                 |
| The VS Code preview                 | no             | The reader installed the extension by its name and opened the preview from its command            |
| The Chrome side panel, DevTools tab | no             | Chrome shows the extension's name and icon above the panel and on the tab                         |

```ts
mountViewer(element, {
	text,
	hints: {},
	format: {},
	theme: '',
	css: '',
	language: 'en',
	brand: { text: 'Acme Inspector', link: 'https://acme.example/' } // or false
});
```

- A link that isn't `http:` or `https:` shows as plain text.
- Blank text shows no line, as `false` does.
- It isn't printed: paper already carries the line naming the file and when it was printed, and a link on paper can't be followed.
- It sits outside `.au-root`, so the data's CSS, which is nested under `.au-root`, can't hide it. The host's own stylesheet restyles it with the `.au-brand` hook ([customizing.md](customizing.md#custom-css)); a page around the tag with `arbitrary-ui::part(brand)`.
