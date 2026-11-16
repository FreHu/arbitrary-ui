<script
	lang="ts"
	module
>
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { MarkdownHtmlOptions } from '@arbitrary-ui/core/infer/markdown';
	import type { RenderSettings } from './context';
	import { safeHtml } from './safe-html';

	/**
	 * How markdown renders here: web images as the reader chose, its words in their language, the
	 * text's own HTML kept where it is safe.
	 */
	export const markdownOptions = (
		s: RenderSettings,
		idPrefix: string
	): MarkdownHtmlOptions => ({
		webImages: !!s.webMedia?.on,
		idPrefix,
		sanitize: (html) =>
			safeHtml(html, { idPrefix, webImages: !!s.webMedia?.on }),
		tasks: {
			done: t('value.markdownTaskDone'),
			open: t('value.markdownTaskOpen')
		},
		calloutTitle: (kind) => t('value.markdownCallout', { kind }),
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
	});
</script>

<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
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
		path
	}: {
		/** The markdown, or its HTML when rendered with more of the file (markdownDocHtml). */
		text: string | { html: string };
		/**
		 * A markdown file's text block: each top-level element (a paragraph, a heading, a code
		 * block) is the path's next part, by its position, as the file's layout numbers them.
		 */
		path?: Path;
	} = $props();

	const s = settings();
	const uid = $props.id();
	const html = $derived(
		typeof text === 'string'
			? markdownHtml(text, markdownOptions(s, `${uid}-`))
			: text.html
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
