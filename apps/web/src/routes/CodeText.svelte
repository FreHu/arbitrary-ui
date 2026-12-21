<script lang="ts">
	// Shows a file's text colored by its language, escaping and all, as an editor would; plain text
	// for a language without a grammar (base64). Goes inside a <pre>: it adds no whitespace of its own.
	import { onMount } from 'svelte';
	import { syntaxHtml } from '@arbitrary-ui/core/infer/values/syntax';

	let { text, lang }: { text: string; lang?: string } = $props();

	/**
	 * Tells whether the page runs in the browser, once mounted. The highlighter loads on first use, so
	 * the server colors a page only where an earlier page loaded it (the dev server, a prerender after
	 * the first), and hydration would meet other HTML than the browser makes: the text stays plain
	 * until mounted, on both sides alike, then colors.
	 */
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	const html = $derived(lang && mounted ? syntaxHtml(text, lang) : undefined);
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -- syntaxHtml escapes the text it colors -->
{#if html}{@html html}{:else}{text}{/if}
