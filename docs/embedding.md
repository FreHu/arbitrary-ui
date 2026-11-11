# Embedding

A company shows its customers JSON: a webhook inspector, an API console, an admin panel. With an Embedded licence ([LICENSING.md](../LICENSING.md)) it puts Arbitrary UI's view inside its own page. This is how, and how to put its own name under the view.

## The line under the document

Under the document, small, a line names what shows it: by default **Arbitrary UI**, linking to the web app. A licensee puts its own name and link there, or none.

It is a setting of the host, the page or app that shows the view, never a hint: hints live beside the data, where anyone who has the data file can change them.

| Host                                | Shows the line | How to set it                                                                                     |
| ----------------------------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| An exported page (Export)           | yes            | Arbitrary UI's name and link                                                                      |
| `arbitrary-ui export`               | yes            | `--brand "Acme Inspector" --brand-link https://acme.example/`, or `--no-brand` ([cli.md](cli.md)) |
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
- It sits outside `.au-root`, so the data's CSS, which is nested under `.au-root`, can't hide it. The host's own stylesheet restyles it with the `.au-brand` hook ([customizing.md](customizing.md#custom-css)).
