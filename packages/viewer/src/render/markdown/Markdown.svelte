<script
	lang="ts"
	module
>
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import { localFileProblem, localImageCaption } from '../local-file-note';
	import type { MarkdownHtmlOptions } from '@arbitrary-ui/core/infer/markdown';
	import { drawnFence, markdownWords } from './markdown-words';
	import { fenceComponentFor } from '../../plugins';
	import type { RenderSettings } from '../context';
	import { directionByText, safeHtml, webAddress } from './safe-html';
	import { loadsUnasked } from '../web-media';
	import { isBuilt } from '../built-address';
	import { enclosingWebImages, WebImages } from '../web-images.svelte';

	/** Gives the caption of a fenced block a plugin draws, or one of a format other tools draw, under what it is. */
	function fence(lang: string) {
		const caption = drawnFence(lang);
		if (caption === undefined && !fenceComponentFor(lang.toLowerCase()))
			return undefined;
		return { caption };
	}

	/**
	 * Sets how markdown renders here: web images as the reader chose (their list of sites, or the page's
	 * answers to the offer in `images`), its words in their language, the text's own HTML kept where it
	 * is safe, fenced blocks a plugin draws in figures. `built` tells an address a formula built.
	 */
	export const markdownOptions = (
		s: RenderSettings,
		idPrefix: string,
		images?: WebImages,
		built: (src: string) => boolean = () => false
	): MarkdownHtmlOptions => {
		const webImages = (src: string) =>
			loadsUnasked(s, images, { url: webAddress(src), built: built(src) });
		return {
			webImages,
			idPrefix,
			sanitize: (html) => safeHtml(html, { idPrefix, webImages }),
			fence,
			...markdownWords()
		};
	};
</script>

<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import {
		markdownHtml,
		type HiddenPart
	} from '@arbitrary-ui/core/infer/markdown';
	import { getAllContexts, mount, unmount } from 'svelte';
	import { urlPath } from '@arbitrary-ui/core/input/folder-path';
	import { typedBlob } from '../media-type';
	import { pathAttr, settings } from '../context';
	import { decodedToggles } from './decoded';
	import { codeBlockTools } from './code-blocks';
	import type { HiddenText } from '@arbitrary-ui/core/infer/markdown/hidden-texts';
	import { showHidden } from './hidden-shown';
	import { partElements } from './part-elements';
	import { proseEditing, sayBoxesOff } from './prose-editing';
	import { webImageAddresses } from './safe-html';
	import { srcsetCandidates } from '@arbitrary-ui/core/infer/markdown';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { answerAt } from '../tooltip.svelte.ts';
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
		path,
		hidden,
		texts
	}: {
		/** Holds the markdown, or its HTML when rendered with more of the file (markdownDocHtml). */
		text: string | { html: string };
		/**
		 * Holds the path of a markdown file's text block: each top-level element (a paragraph, a heading, a code
		 * block) is the path's next part, by its position, as the file's layout numbers them.
		 */
		path?: Path;
		/** Lists what the text has that the page draws nothing for, shown while Edit is on (markdownHidden). */
		hidden?: readonly HiddenPart[];
		/** Lists the hidden texts to show while reading (markdownHiddenTexts). */
		texts?: readonly HiddenText[];
	} = $props();

	const s = settings();
	const uid = $props.id();
	const enclosing = enclosingWebImages();
	/** Holds its images from the web: the page's when it's part of one (MarkdownDocument), else its own. */
	const images = enclosing ?? new WebImages();
	/** Tells whether a formula made the text and this address in it. */
	const built = (address: string) =>
		typeof text === 'string' && isBuilt(s, text) && isBuilt(s, address);
	// Marked last: the code blocks are colored by matching their HTML, which a mark inside would break.
	const html = $derived(
		markHiddenHtml(
			typeof text === 'string'
				? markdownHtml(text, markdownOptions(s, `${uid}-`, images, built))
				: text.html
		)
	);
	images.hold(() =>
		webImageAddresses(html).map((url) => ({ url, built: built(url) }))
	);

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
			box.title = localFileProblem(s, path, why || undefined);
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
			const href = a.getAttribute('href') ?? '';
			if (href.startsWith('#')) continue;
			if (s.linkAsWords?.(href)) {
				a.removeAttribute('href');
				continue;
			}
			if (/^https?:/i.test(href) && built(href))
				a.setAttribute('title', t('value.openLink', { host: href }));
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
		for (const { at, els } of partElements(node))
			for (const el of els)
				if (marked) el.dataset.path = stringify([...path, at]);
				else delete el.dataset.path;
	}

	/** Shows the text's hidden texts where they stand, once the reader asked for them. */
	function hiddenShown(node: HTMLElement) {
		void html;
		if (texts && !s.edit) return showHidden(node, texts, hidden ?? []);
	}

	/** Opens each element for editing as its markdown while Edit is on (prose-editing.ts). */
	function editable(node: HTMLElement) {
		void html;
		const { edit, canEdit } = s;
		if (!path) return;
		if (edit && s.maskedAt?.(path)) {
			const say = () => answerAt(node, t('value.editMasked'));
			node.addEventListener('click', say);
			return () => node.removeEventListener('click', say);
		}
		if (edit) return proseEditing(node, path, edit, contexts, hidden);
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
	{@attach hiddenShown}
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
