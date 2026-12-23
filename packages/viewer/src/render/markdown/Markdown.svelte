<script
	lang="ts"
	module
>
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { localFileProblem, localImageCaption } from '../local-file-note';
	import {
		DRAWN_FENCES,
		type DrawnFence,
		type MarkdownHtmlOptions
	} from '@arbitrary-ui/core/infer/markdown';
	import { fenceComponentFor } from '../../plugins';
	import type { RenderSettings } from '../context';
	import { directionByText, safeHtml, webAddress } from './safe-html';
	import { allowsWeb } from '../web-media';
	import { enclosingWebImages, WebImages } from '../web-images.svelte';

	/** Gives the caption of a fenced block a plugin draws, or one of a format other tools draw, under what it is. */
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
	 * Sets how markdown renders here: web images as the reader chose (their list of sites, or the page's
	 * answers to the offer in `images`), its words in their language, the text's own HTML kept where it
	 * is safe, fenced blocks a plugin draws in figures.
	 */
	export const markdownOptions = (
		s: RenderSettings,
		idPrefix: string,
		images?: WebImages
	): MarkdownHtmlOptions => {
		const webImages = (src: string) => {
			const url = webAddress(src);
			return allowsWeb(s.webMedia, url) || !!images?.shows(url);
		};
		return {
			webImages,
			idPrefix,
			sanitize: (html) => safeHtml(html, { idPrefix, webImages }),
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
		};
	};
</script>

<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { getAllContexts, mount, unmount } from 'svelte';
	import { urlPath } from '@arbitrary-ui/core/input/folder-path';
	import { typedBlob } from '../media-type';
	import { pathAttr, settings } from '../context';
	import { decodedToggles } from './decoded';
	import { codeBlockTools } from './code-blocks';
	import { proseEditing, sayBoxesOff, textParts } from './prose-editing';
	import { srcsetCandidates, webImageAddresses } from './safe-html';
	import { markHiddenHtml, markTips } from '../hidden-marks';
	import WebImagesOffer from '../WebImagesOffer.svelte';

	/**
	 * Renders markdown from the data, as CommonMark with GFM and the callouts docs sites write. The text's
	 * own HTML is kept only as far as it's safe (safe-html.ts): it can't run or restyle the page.
	 * Its images on the web show when the reader turned that on (WebMedia) or answers the offer to;
	 * else their alt text. Its images by a path in the data's folder show, read through the host.
	 */
	let {
		text,
		path
	}: {
		/** Holds the markdown, or its HTML when rendered with more of the file (markdownDocHtml). */
		text: string | { html: string };
		/**
		 * Holds the path of a markdown file's text block: each top-level element (a paragraph, a heading, a code
		 * block) is the path's next part, by its position, as the file's layout numbers them.
		 */
		path?: Path;
	} = $props();

	const s = settings();
	const uid = $props.id();
	const enclosing = enclosingWebImages();
	/** Holds its images from the web: the page's when it's part of one (MarkdownDocument), else its own. */
	const images = enclosing ?? new WebImages();
	// Marked last: the code blocks are colored by matching their HTML, which a mark inside would break.
	const html = $derived(
		markHiddenHtml(
			typeof text === 'string'
				? markdownHtml(text, markdownOptions(s, `${uid}-`, images))
				: text.html
		)
	);
	images.hold(() => webImageAddresses(html));

	/**
	 * Loads images by a path in the data's folder (safe-html.ts marks them), their bytes read through the
	 * host as blob: URLs: the page never asks its own address for them. One the host can't give
	 * shows its alt text and says why, in the box safe-html put around it.
	 */
	function folderImages(node: HTMLElement) {
		void html;
		const made: string[] = [];
		let gone = false;
		/** Makes a blob: URL for the file `raw` names, keeping its fragment (`#gh-dark-mode-only`). */
		const read = async (raw: string) => {
			const path = urlPath(raw);
			const blob = path === undefined ? undefined : await s.localFile?.(path);
			if (!blob || gone) return undefined;
			const url = URL.createObjectURL(typedBlob(blob, path!));
			made.push(url);
			const hash = raw.indexOf('#');
			return hash < 0 ? url : url + raw.slice(hash);
		};
		/** Reads each file a `srcset` names, as `read` does, into one of blob: URLs; a candidate not found is left out. */
		const readSrcset = async (raw: string) => {
			const found = await Promise.all(
				srcsetCandidates(raw).map(async (c) => {
					const url = c.url.startsWith('data:')
						? c.url
						: await read(c.url).catch(() => undefined);
					return url && [url, ...c.descriptors].join(' ');
				})
			);
			return found.filter(Boolean).join(', ');
		};
		const show = async (box: HTMLElement, img: HTMLImageElement) => {
			// A <picture>'s other sources and the image's own srcset first, so the image doesn't load
			// one it won't keep.
			for (const source of box.querySelectorAll<HTMLSourceElement>(
				'source[data-au-local-srcset]'
			))
				source.srcset = await readSrcset(source.dataset.auLocalSrcset ?? '');
			const own = img.dataset.auLocalSrcset;
			if (own) img.srcset = await readSrcset(own);
			const url = await read(img.dataset.auLocal ?? '');
			if (gone) return;
			if (url) img.src = url;
			else notShown(box, img);
		};
		const notShown = (
			box: HTMLElement,
			img: HTMLImageElement,
			why?: string
		) => {
			const raw = img.dataset.auLocal ?? '';
			const path = urlPath(raw) ?? raw;
			const name = img.alt || path;
			box.classList.add('au-image-missing');
			box.title = localFileProblem(path, why || undefined);
			box.textContent = localImageCaption(name, !!why);
		};
		for (const box of node.querySelectorAll<HTMLElement>('.au-local-image')) {
			const img = box.querySelector<HTMLImageElement>('img[data-au-local]');
			if (img)
				show(box, img).catch((e: unknown) => {
					if (!gone) notShown(box, img, messageOf(e));
				});
		}
		return () => {
			gone = true;
			for (const url of made) URL.revokeObjectURL(url);
		};
	}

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
	 * Draws a plugin's fenced block inside its figure, with the page's context: the code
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
			for (const d of drawn) unmount(d);
		};
	}

	/** Each element carries its path when the page marks paths: to be found, and found in the text. */
	function partPaths(node: HTMLElement) {
		void html;
		const marked = path && pathAttr(s, path) !== undefined;
		// Footnotes come after the text's own elements, which the layout numbers; definitions
		// from elsewhere in the file show nothing.
		textParts(node).forEach((el, i) => {
			if (marked) el.dataset.path = stringify([...path, i]);
			else delete el.dataset.path;
		});
	}

	/** Opens each element for editing as its markdown while Edit values is on (prose-editing.ts). */
	function editable(node: HTMLElement) {
		void html;
		const { edit, canEdit } = s;
		if (!path) return;
		if (edit) return proseEditing(node, path, edit, contexts);
		return canEdit && sayBoxesOff(node, path, canEdit);
	}
</script>

{#if !enclosing}<WebImagesOffer {images} />{/if}
<div
	class="au-markdown"
	{@attach folderImages}
	{@attach linksAndToggles}
	{@attach partPaths}
	{@attach drawnFences}
	{@attach editable}
	{@attach (node) => {
		void html;
		return markTips(node);
	}}
	{@attach (node) => {
		void html;
		return codeBlockTools(node);
	}}
	{@attach (node) => {
		void html;
		directionByText(node);
	}}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output, the text's own HTML sanitized (safe-html.ts) -->
	{@html html}
</div>
