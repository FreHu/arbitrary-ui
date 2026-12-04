<script lang="ts">
	// Shows a file on the site's pages through the <arbitrary-ui> tag, as a customer's page would: the
	// script loads on first use (tag.ts), then each prop goes onto the tag as its property or attribute.
	import { onMount } from 'svelte';
	import { SITE_LICENSE_KEY } from './site-license';
	import { inBackground, loadTag, type Tag } from './tag';

	let {
		text,
		files,
		name,
		options,
		css = '',
		theme = '',
		localFile
	}: {
		text: string;
		/** Holds files the tag compares, in place of `text`. */
		files?: { name: string; text: string }[];
		name?: string;
		/** Takes an aui file's options, as an object or its text. */
		options: object | string;
		css?: string;
		/** Names a built-in theme, as the tag's `theme` attribute takes it; empty is Slate. */
		theme?: string;
		localFile?: (path: string) => Promise<Blob | undefined>;
	} = $props();

	let tag = $state<Tag>();
	let loaded = $state(false);
	/** Holds the page's light or dark, which the tag follows, also when the header's toggle switches it. */
	let colorScheme = $state<'light' | 'dark'>();

	onMount(() => {
		const html = document.documentElement;
		const follow = () => {
			const shown = html.dataset.colorScheme;
			colorScheme = shown === 'dark' || shown === 'light' ? shown : undefined;
		};
		follow();
		const watch = new MutationObserver(follow);
		watch.observe(html, {
			attributes: true,
			attributeFilter: ['data-color-scheme']
		});
		inBackground(loadTag().then(() => (loaded = true)));
		return () => watch.disconnect();
	});

	$effect(() => {
		if (!tag || !loaded) return;
		// localFile before the text: the viewer asks for it once, as it starts.
		tag.localFile = localFile;
		tag.name = name;
		tag.options = options;
		tag.css = css;
		if (files) tag.files = files;
		else tag.text = text;
	});
</script>

<arbitrary-ui
	bind:this={tag}
	theme={theme || undefined}
	dark={colorScheme === 'dark' ? '' : undefined}
	light={colorScheme === 'light' ? '' : undefined}
	lang="en"
	no-brand
	license-key={SITE_LICENSE_KEY}
></arbitrary-ui>
