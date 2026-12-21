# In your own page

Under an agreement for building Arbitrary UI into a product, a company can put its view inside its own pages, with its own name under it.

## What it adds

- **One script and one tag**, `<arbitrary-ui>`, in any page, whatever framework it is built with.
- **Your page's styles don't reach into it**, nor its into your page.
- **Your name under the view** and your own link, with a license key.

## Getting it

Ask for an agreement on [the business page](https://ui.arbitrary.one/business#licensing).

## Try it

This is the whole setup:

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

And this is what it would show for a carrier's deliveries, with those options:

```json #deliveries
[
	{
		"id": "PCL-70000",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-16T11:00:00.000Z",
		"weightKg": 0.7,
		"hours": 17.4
	},
	{
		"id": "PCL-70001",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-29T17:00:00.000Z",
		"weightKg": 0.6,
		"hours": 66.1
	},
	{
		"id": "PCL-70002",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-23T15:00:00.000Z",
		"weightKg": 0.6,
		"hours": 15.9
	},
	{
		"id": "PCL-70003",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-30T09:00:00.000Z",
		"weightKg": 2,
		"hours": 68.6
	},
	{
		"id": "PCL-70004",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-26T04:00:00.000Z",
		"weightKg": 6,
		"hours": 91.7
	},
	{
		"id": "PCL-70005",
		"carrier": "Parcel One",
		"shippedAt": "2026-07-01T17:00:00.000Z",
		"weightKg": 0.4,
		"hours": 19.7
	}
]
```

The site's home page runs this tag.

## More

Attributes, options and the license key: [docs/embedding.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/embedding.md).
