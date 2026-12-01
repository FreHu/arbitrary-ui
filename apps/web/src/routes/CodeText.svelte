<script lang="ts">
	// Shows a file's text colored by its language, escaping and all, as an editor would; plain text
	// for a language without a grammar (base64). Goes inside a <pre>: it adds no whitespace of its own.
	import { syntaxHtml } from '@arbitrary-ui/core/infer/values/syntax';

	let { text, lang }: { text: string; lang?: string } = $props();

	const html = $derived(lang ? syntaxHtml(text, lang) : undefined);
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -- syntaxHtml escapes the text it colors -->
{#if html}{@html html}{:else}{text}{/if}
