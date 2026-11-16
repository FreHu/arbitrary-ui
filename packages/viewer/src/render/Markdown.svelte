<script lang="ts">
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { settings } from './context';
	import { decodedToggles } from './decoded';

	/**
	 * Markdown from the data, as CommonMark with GFM tables. micromark escapes raw HTML and drops links with
	 * unsafe protocols (`javascript:`) by default: the text can't put markup of its own in the page.
	 * Its images on the web show only when the reader turned that on (WebMedia); else they're links.
	 */
	let { text }: { text: string } = $props();

	const s = settings();
	const html = $derived(markdownHtml(text, { webImages: !!s.webMedia?.on }));

	/** Links lead out of the page, to where the data points; decoded base64 swaps back on a click. */
	function linksAndToggles(node: HTMLElement) {
		void html;
		for (const a of node.querySelectorAll('a[href]')) {
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noreferrer noopener');
		}
		return decodedToggles(node);
	}
</script>

<div
	class="au-markdown"
	{@attach linksAndToggles}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output: raw HTML escaped, unsafe links dropped -->
	{@html html}
</div>
