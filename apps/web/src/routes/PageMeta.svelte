<script lang="ts">
	// Sets a site page's title and what search engines and link previews read about it.
	import { PREVIEW_IMAGE, SITE } from './site';

	let {
		title,
		description,
		previewTitle,
		previewDescription,
		path
	}: {
		/** Sets the browser tab's and the search result's. */
		title: string;
		description: string;
		/** Sets a link preview's, shorter than the search result's. */
		previewTitle: string;
		previewDescription: string;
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
		content="The Arbitrary UI page: its headline above a table of orders it made from a JSON file"
	/>
	<meta
		name="twitter:card"
		content="summary_large_image"
	/>
</svelte:head>
