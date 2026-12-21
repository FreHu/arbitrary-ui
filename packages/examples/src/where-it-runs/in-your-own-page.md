# In your own page

Under an agreement for building Arbitrary UI into a product, a company can put its view inside its own pages, with its own name under it.

## What it adds

- **One script and one tag**, `<arbitrary-ui>`, in any page, whatever framework it is built with.
- **Your page's styles don't reach into it**, nor its into your page.
- **Your name under the view** and your own link, with a license key.

## Getting it

Ask for an agreement on [the business page](https://ui.arbitrary.one/business#licensing). Then this is the whole setup:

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
></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.options = { carrier: { format: 'chip' }, hours: { sourceUnit: 'h' } };
	view.text = responseBody;
</script>
```

[The site's home page](https://ui.arbitrary.one/) runs this tag.

## More

Attributes, options and the license key: [docs/embedding.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/embedding.md).
