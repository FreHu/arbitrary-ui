<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from './context';
	import { decodedToggles } from './decoded';

	/**
	 * Markdown from the data, as CommonMark with GFM tables. micromark escapes raw HTML and drops links with
	 * unsafe protocols (`javascript:`) by default: the text can't put markup of its own in the page.
	 * Its images on the web show only when the reader turned that on (WebMedia); else they're links.
	 */
	let {
		text,
		path
	}: {
		text: string;
		/**
		 * A markdown file's text block: each top-level element (a paragraph, a heading, a code
		 * block) is the path's next part, by its position, as the file's layout numbers them.
		 */
		path?: Path;
	} = $props();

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

	/** Each element carries its path when the page marks paths: to be found, and found in the text. */
	function partPaths(node: HTMLElement) {
		void html;
		const marked = path && pathAttr(s, path) !== undefined;
		[...node.children].forEach((el, i) => {
			if (marked)
				(el as HTMLElement).dataset.path = JSON.stringify([...path, i]);
			else delete (el as HTMLElement).dataset.path;
		});
	}
</script>

<div
	class="au-markdown"
	{@attach linksAndToggles}
	{@attach partPaths}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output: raw HTML escaped, unsafe links dropped -->
	{@html html}
</div>
