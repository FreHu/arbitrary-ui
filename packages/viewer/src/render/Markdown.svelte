<script lang="ts">
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';

	/**
	 * Markdown from the data, as CommonMark with GFM tables. micromark escapes raw HTML and drops links with
	 * unsafe protocols (`javascript:`) by default: the text can't put markup of its own in the page.
	 */
	let { text }: { text: string } = $props();

	const html = $derived(markdownHtml(text));

	/** Links lead out of the page, to where the data points. */
	function external(node: HTMLElement) {
		void html;
		for (const a of node.querySelectorAll('a[href]')) {
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noreferrer noopener');
		}
	}
</script>

<div
	class="au-markdown"
	{@attach external}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output: raw HTML escaped, unsafe links dropped -->
	{@html html}
</div>
