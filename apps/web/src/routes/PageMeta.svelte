<script lang="ts">
	// Sets a site page's title and what search engines and link previews read about it.
	import { PREVIEW_IMAGE, SITE } from './site';

	let {
		title,
		description,
		previewTitle,
		previewDescription,
		previewImageAlt = 'Arbitrary UI: Interactive docs from any data — an orders.json table with histograms, currencies and status pills beside a synced grouped bar chart',
		path
	}: {
		/** Sets the browser tab's and the search result's. */
		title: string;
		description: string;
		/** Sets a link preview's, which may be shorter than the search result's. */
		previewTitle: string;
		previewDescription: string;
		/** Describes og.png for link previews and screen readers. */
		previewImageAlt?: string;
		/** Holds the page's path under the site, without the leading slash: '' or 'business'. */
		path: string;
	} = $props();

	const url = $derived(`${SITE}${path}`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta
		name="description"
		content={description}
	/>
	<link
		rel="canonical"
		href={url}
	/>
	<meta
		property="og:type"
		content="website"
	/>
	<meta
		property="og:locale"
		content="en_US"
	/>
	<meta
		property="og:site_name"
		content="Arbitrary UI"
	/>
	<meta
		property="og:url"
		content={url}
	/>
	<meta
		property="og:title"
		content={previewTitle}
	/>
	<meta
		property="og:description"
		content={previewDescription}
	/>
	<meta
		property="og:image"
		content={PREVIEW_IMAGE}
	/>
	<meta
		property="og:image:width"
		content="1200"
	/>
	<meta
		property="og:image:height"
		content="630"
	/>
	<meta
		property="og:image:alt"
		content={previewImageAlt}
	/>
	<meta
		name="twitter:card"
		content="summary_large_image"
	/>
	<meta
		name="twitter:title"
		content={previewTitle}
	/>
	<meta
		name="twitter:description"
		content={previewDescription}
	/>
	<meta
		name="twitter:image"
		content={PREVIEW_IMAGE}
	/>
	<meta
		name="twitter:image:alt"
		content={previewImageAlt}
	/>
</svelte:head>
