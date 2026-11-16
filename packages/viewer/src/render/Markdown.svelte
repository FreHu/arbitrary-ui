<script
	lang="ts"
	module
>
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		DRAWN_FENCES,
		type DrawnFence,
		type MarkdownHtmlOptions
	} from '@arbitrary-ui/core/infer/markdown';
	import { fenceComponentFor } from '../plugins';
	import type { RenderSettings } from './context';
	import { safeHtml } from './safe-html';

	/** A fenced block a plugin draws, or one of a format other tools draw, under what it is. */
	function fence(lang: string) {
		const lower = lang.toLowerCase();
		const known = (DRAWN_FENCES as readonly string[]).includes(lower);
		if (!known && !fenceComponentFor(lower)) return undefined;
		return {
			caption: known
				? t('value.markdownFence', {
						lang: lower.replace('-', '') as Exclude<DrawnFence, 'vega-lite'>
					})
				: undefined
		};
	}

	/**
	 * How markdown renders here: web images as the reader chose, its words in their language, the
	 * text's own HTML kept where it is safe, fenced blocks a plugin draws in figures.
	 */
	export const markdownOptions = (
		s: RenderSettings,
		idPrefix: string
	): MarkdownHtmlOptions => ({
		webImages: !!s.webMedia?.on,
		idPrefix,
		sanitize: (html) =>
			safeHtml(html, { idPrefix, webImages: !!s.webMedia?.on }),
		fence,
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
	import { getAllContexts, mount, unmount } from 'svelte';
	import { pathAttr, settings } from './context';
	import { decodedToggles } from './decoded';

	/**
	 * Markdown from the data, as CommonMark with GFM and the callouts docs sites write. The text's
	 * own HTML is kept only as far as it's safe (safe-html.ts): it can't run or restyle the page.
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

	const contexts = getAllContexts();

	/**
	 * A fenced block a plugin draws, drawn inside its figure, with the page's context: the code
	 * stays beside it, hidden, for search and copying. The figure is the HTML's, not Svelte's.
	 */
	function drawnFences(node: HTMLElement) {
		void html;
		const drawn: Record<string, unknown>[] = [];
		for (const figure of node.querySelectorAll<HTMLElement>(
			'figure.au-fence'
		)) {
			const lang = (figure.dataset.lang ?? '').toLowerCase();
			const code = (figure.querySelector('pre')?.textContent ?? '').replace(
				/\n$/,
				''
			);
			const component = fenceComponentFor(lang, { code });
			if (!component) continue;
			drawn.push(
				mount(component, {
					target: figure,
					props: { code, lang },
					context: contexts
				})
			);
			figure.dataset.drawn = '';
		}
		// Inline code naming a language, drawn just before it in the line.
		for (const code of node.querySelectorAll<HTMLElement>(
			':not(pre) > code[class^="language-"]'
		)) {
			const lang = code.className.slice('language-'.length).toLowerCase();
			const component = fenceComponentFor(lang, {
				inline: true,
				code: code.textContent ?? ''
			});
			if (!component || !code.parentNode) continue;
			drawn.push(
				mount(component, {
					target: code.parentNode as Element,
					anchor: code,
					props: {
						code: code.textContent ?? '',
						lang,
						inline: true
					},
					context: contexts
				})
			);
			code.dataset.drawn = '';
		}
		return () => {
			for (const d of drawn) void unmount(d);
		};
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
	{@attach drawnFences}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output, the text's own HTML sanitized (safe-html.ts) -->
	{@html html}
</div>
