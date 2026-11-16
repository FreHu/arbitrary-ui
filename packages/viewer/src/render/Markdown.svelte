<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from './context';
	import { decodedToggles } from './decoded';

	/**
	 * Markdown from the data, as CommonMark with GFM. micromark escapes raw HTML and drops links with
	 * unsafe protocols (`javascript:`) by default: the text can't put markup of its own in the page.
	 * Its images on the web show only when the reader turned that on (WebMedia); else they're links.
	 */
	let {
		text,
		definitions,
		path
	}: {
		text: string;
		/** Link and footnote definitions from the rest of the file, for references in `text`. */
		definitions?: string;
		/**
		 * A markdown file's text block: each top-level element (a paragraph, a heading, a code
		 * block) is the path's next part, by its position, as the file's layout numbers them.
		 */
		path?: Path;
	} = $props();

	const s = settings();
	const uid = $props.id();
	const idPrefix = `${uid}-`;
	const html = $derived(
		markdownHtml(text, {
			webImages: !!s.webMedia?.on,
			definitions,
			idPrefix,
			footnotes: {
				label: t('value.markdownFootnotes'),
				backLabel: (note, citation) =>
					citation > 1
						? t('value.markdownFootnoteBackAgain', {
								n: String(note + 1),
								m: String(citation)
							})
						: t('value.markdownFootnoteBack', { n: String(note + 1) })
			}
		})
	);

	/**
	 * Links lead out of the page, to where the data points; one to a place in the text (a heading,
	 * a footnote and back) scrolls there, by Preview. Decoded base64 swaps back on a click.
	 */
	function linksAndToggles(node: HTMLElement) {
		void html;
		for (const a of node.querySelectorAll('a[href]')) {
			if (a.getAttribute('href')?.startsWith('#')) continue;
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noreferrer noopener');
		}
		return decodedToggles(node);
	}

	/** Each element carries its path when the page marks paths: to be found, and found in the text. */
	function partPaths(node: HTMLElement) {
		void html;
		const marked = path && pathAttr(s, path) !== undefined;
		// Footnotes come after the text's own elements, which the layout numbers; definitions
		// from elsewhere in the file show nothing.
		const parts = [...node.children].filter(
			(el) => !el.matches('section[data-footnotes]')
		);
		parts.forEach((el, i) => {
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
