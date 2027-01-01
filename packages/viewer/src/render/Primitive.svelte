<script lang="ts">
	import { tooltip, whenCut } from './tooltip.svelte.ts';
	import { LONG_TEXT } from './table/table-view';
	// Links here point at URLs from the user's data, never at app routes.
	import { formatCode } from '@arbitrary-ui/core/infer/values/code';
	import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { charsAfter, cutText } from '@arbitrary-ui/core/infer/shorten';
	import { icuTokens, isIcu } from '@arbitrary-ui/core/infer/values/icu';
	import { MAX_COLORED } from '@arbitrary-ui/core/infer/values/syntax';
	import { syntaxHtml } from '@arbitrary-ui/core/infer/values/highlight';
	import { decodedToggles } from './markdown/decoded';
	import { codeBlockTools } from './markdown/code-blocks';
	import {
		headingLevel,
		type FieldOptions,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import { formatValue, type Tone } from '@arbitrary-ui/core/infer/values';
	import { cellTail } from './table/cells';
	import { ellipsis } from './table/ellipsis';
	import { markCut } from './clamped';
	import { keepBadge } from './end-badge';
	import { copyText } from './clipboard';
	import SpriteIcon from './SpriteIcon.svelte';
	import { loadsUnasked, offersWeb } from './web-media';
	import { isBuilt } from './built-address';
	import { enclosingWebImages } from './web-images.svelte';
	import WebImageWaiting from './WebImageWaiting.svelte';
	import IconImage from '~icons/lucide/image';
	import IconTriangleAlert from '~icons/lucide/triangle-alert';
	import CutMark from './CutMark.svelte';
	import AriaTree from './AriaTree.svelte';
	import { componentFor } from '../plugins';
	import { FileBeside } from './file-beside.svelte';
	import Chip from './Chip.svelte';
	import {
		countFormatter,
		cutAt,
		inOpenApi,
		markCutAt,
		samePath,
		settings,
		shownLarge
	} from './context';
	import { markdownGlimpse } from '@arbitrary-ui/core/infer/markdown';
	import { markupAt } from '@arbitrary-ui/core/infer/values/written-digits';
	import { openApiOptions } from '@arbitrary-ui/core/infer/formats/openapi';
	import JsonDocument from './JsonDocument.svelte';
	import Markdown from './markdown/Markdown.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { localFileTitle } from './local-file-note';
	import RefLink from './RefLink.svelte';
	import { hiddenText } from './HiddenText.svelte';
	import { markHiddenHtml, markTips } from './hidden-marks';
	import { markHidden } from '@arbitrary-ui/core/infer/values/hidden-chars';
	import { everyMinute } from './clock.svelte';

	let {
		key,
		heldAs = key,
		value,
		parent,
		path,
		fieldOptions,
		depth = 0,
		clamp = false,
		summary = false,
		open = false,
		text,
		title,
		marksCut = false,
		oncut
	}: {
		key?: string;
		/** Names the value in `parent` where that isn't `key`: a comparison's line holds it by its file. */
		heldAs?: string;
		value: unknown;
		parent?: unknown;
		path?: Path;
		fieldOptions?: FieldOptions;
		depth?: number;
		/** In a table cell: long text shows two lines, a link one line cut short. */
		clamp?: boolean;
		/**
		 * Shows a glimpse of a value too big for a table's column (see opensBelow), nothing clickable in
		 * it: the cell opens the rest in the row below.
		 */
		summary?: boolean;
		/** Shows all of it, already open: that row below. */
		open?: boolean;
		/** Replaces the value's own text, which its link and tooltip keep: a tree's leaf names its last segment. */
		text?: string;
		/** Replaces the tooltip a replaced `text` gets, which is the value's own text. */
		title?: string;
		/** Marks the cell (`markCut`) while its two lines hide some of the text, for its arrow to show. */
		marksCut?: boolean;
		/** Hears that they do, once measured; another function measures anew. */
		oncut?: () => void;
	} = $props();

	const s = settings();
	/** Holds the page's images from the web that wait, and what the reader answered its offer. */
	const images = enclosingWebImages();
	const openApi = inOpenApi();
	/** Holds the markdown a markdown table's cell was written as. */
	const markup = $derived.by(() => {
		if (heldAs === undefined) return undefined;
		const own = markupAt(parent, heldAs);
		return own !== undefined
			&& (parent as Record<string, unknown>)[heldAs] === value
			? own
			: undefined;
	});
	const formatCount = countFormatter();
	const f = $derived.by(() => {
		const formatted = formatValue(
			key,
			value,
			parent,
			s.format,
			openApi() ? openApiOptions(key, fieldOptions) : fieldOptions,
			heldAs
		);
		if (formatted.live) everyMinute();
		return text === undefined
			? formatted
			: {
					...formatted,
					text,
					title:
						title
						?? formatted.title
						?? (formatted.text === text ? undefined : formatted.text)
				};
	});
	/** Holds the component that shows a plugin's kind. */
	const Plugged = $derived(componentFor(f.kind));
	/**
	 * Shows all of the value, once the reader asks; another value starts shown as usual. A table
	 * reuses its cells from page to page, so the next page's value lands in this component.
	 */
	let showFull = $derived.by(() => {
		void value;
		return false;
	});
	const isLarge = shownLarge();
	/**
	 * Tells whether this is the image the document is about (see markShownLarge): fitted to the pane, never past its
	 * own size, where elsewhere an image is a thumbnail. A click shows it at its own size.
	 */
	const large = $derived(
		f.kind === 'image' && !clamp && !summary && isLarge(key, parent, path)
	);
	/** Marks an image that is large and cut down to fit: only then does a click have more to show. */
	let reduced = $state(false);
	function fitted(img: HTMLImageElement) {
		const check = () => {
			if (!img.naturalWidth) return;
			reduced =
				img.naturalWidth > img.clientWidth + 1
				|| img.naturalHeight > img.clientHeight + 1;
		};
		const resized = new ResizeObserver(check);
		resized.observe(img);
		img.addEventListener('load', check);
		return () => {
			resized.disconnect();
			img.removeEventListener('load', check);
		};
	}
	/** Reads an image's path beside the data from its folder: shown as one in the data is. */
	const beside = new FileBeside(s, () =>
		f.kind === 'image' ? f.local : undefined
	);
	/** Says why an image beside the data isn't shown: not there, or there but unreadable. */
	const besideTitle = $derived.by(() => {
		if (f.kind !== 'image' || !f.local) return undefined;
		return localFileTitle(s, f.local, beside);
	});
	/** It wouldn't load: shown as the link it is. Another value gets its own try. */
	let webFailed = $derived.by(() => {
		void value;
		return false;
	});
	const onWeb = $derived(f.kind === 'image' && !f.inline && !f.local);
	/** Tells whether a formula built the image's address. */
	const built = $derived(
		onWeb && typeof value === 'string' && isBuilt(s, value)
	);
	/** Holds an image on the web, shown because the reader allowed its site (WebMedia) or this page's. */
	const webImage = $derived(
		onWeb
			&& !!f.href
			&& loadsUnasked(s, images, { url: f.href, built })
			&& !webFailed
	);
	/**
	 * Counts, in a table cell, the characters a value too wide for its column keeps after the "…": a path's,
	 * an address's or an ID's end unless the `ellipsis` option says otherwise, none for `end`; undefined
	 * where the value wraps instead. An address's end is the record's own part (`…/Orders(10248)`),
	 * where a column of them all start the same.
	 */
	const tail = $derived(cellTail(f, fieldOptions?.ellipsis, clamp, open));
	/** Holds code in the string, laid out and colored: escaped HTML, built only once it's shown. */
	const codeHtml = $derived.by(() => {
		if (f.kind !== 'code' || !f.code || !(showFull || codeOpen)) return '';
		const lang = f.code.lang;
		// A language it doesn't lay out (a TypeScript file's): as written, colored by its grammar.
		if (!lang)
			return markHiddenHtml(
				(f.code.language && syntaxHtml(f.text, f.code.language))
					?? escapeHtml(f.text)
			);
		const laidOut = formatCode(f.text, lang);
		return markHiddenHtml(syntaxHtml(laidOut, lang) ?? escapeHtml(laidOut));
	});
	/** The code is the whole document (a code file): open, as tall as it is, not a glimpse to open. */
	const wholeCode = $derived(
		f.kind === 'code' && !clamp && !summary && path?.length === 0
	);
	const codeOpen = $derived(open || wholeCode);
	/**
	 * Tells whether the text shown holds a character to mark (see HiddenText.svelte), and is the data's
	 * own string or a piece of it, not one a format wrote.
	 */
	const hasMarks = $derived(
		typeof value === 'string'
			&& (f.text === value || value.includes(f.text))
			&& !!markHidden(f.text)
	);
	/** Tells whether the text is an ICU message, by its branches or because the options say so: colored in place. */
	const icu = $derived(
		(f.kind === 'text' || f.kind === 'multiline')
			&& f.text.length <= MAX_COLORED
			&& (fieldOptions?.language?.toLowerCase() === 'icu' || isIcu(f.text))
	);
	const level = $derived(headingLevel(fieldOptions));
	const textClass = $derived(
		fieldOptions?.text?.map((s) => `au-${s}`).join(' ')
	);
	const LONG = 280;
	/** Limits how long a text shows whole where it can be changed; a longer one waits behind its link. */
	const WHOLE = 20_000;
	/** Limits how much of a text a cell holds: two lines of a very wide column show less. */
	const GLIMPSE = 600;

	/** Holds what a cell shows of a value that opens below: a snapshot's headings, the start of a code. */
	const glimpse = $derived.by(() => {
		if (f.aria) return f.aria.glimpse;
		const start = cutText(f.text, 200);
		return start.trimEnd() + (start.length < f.text.length ? '…' : '');
	});
	const endsInBadge = $derived.by(() => {
		// Read, so another value in a reused cell is measured anew.
		void glimpse;
		return (el: HTMLElement) => keepBadge(el);
	});

	const plainText = $derived(f.kind === 'text' || f.kind === 'multiline');
	/** Names the element a text goes in: a link where its column has one, however long the text and whether it can be changed. */
	const textTag = $derived(f.href ? 'a' : 'span');
	const linkTo = $derived(
		f.href
			? {
					href: f.href,
					...(f.href.startsWith('http') && {
						target: '_blank',
						rel: 'noreferrer noopener'
					})
				}
			: {}
	);
	/**
	 * Marks whether the cell shows all of the text: measured, unless what shows is a glimpse of
	 * something else (code, markdown) or already the text cut short.
	 */
	const watchCut = $derived.by(() => {
		if (!marksCut) return undefined;
		// Read, so another value in a reused cell is measured anew: its two lines may be as tall.
		const measured = plainText && !markup && f.text.length <= GLIMPSE;
		const heard = oncut;
		return (el: HTMLElement) => markCut(el, measured, heard);
	});

	/** Finds cut-short JSON above this value: the path of the value its cut fell inside. */
	const outerCut = cutAt();
	const cutHere = $derived.by(() => {
		const cut = path && outerCut();
		return !!path && !!cut && samePath(cut, path);
	});
	markCutAt(() =>
		f.encoded?.as === 'cut' && f.encoded.at && path
			? [...path, ...f.encoded.at]
			: outerCut()
	);

	/** Names what the JSON was decoded from; plain or cut-short JSON text has its field's icon instead. */
	const badge = $derived.by((): { text: string; title: string } | undefined => {
		const e = f.encoded;
		if (e?.as === 'jwt') {
			const { alg, typ, kid } = e.header;
			return {
				text: t('value.jwtBadge', { alg: String(alg) }),
				title: t('value.jwtTitle', {
					header: stringify({
						alg,
						typ,
						kid
					})
				})
			};
		}
		if (e?.as === 'base64' || (e?.as === 'cut' && e.base64))
			return {
				text: t('value.encodedBase64Json'),
				title: t('value.decodedInCode')
			};
		return undefined;
	});
</script>

{#snippet label(text: string)}
	<span class="badge kind">
		{text}
	</span>
{/snippet}

<!-- What opens in place: its badge and the start of its text on one line. In a cell the text comes first, as
     the column's other texts start there. -->
{#snippet closed(caption: string, start: string, mono = false)}
	{#snippet peek()}
		{#if !showFull}
			<span class={['peek small-note', { mono }]}>{start}</span>
		{/if}
	{/snippet}
	{#if clamp}{@render peek()}{/if}
	{@render label(caption)}
	{#if !clamp}{@render peek()}{/if}
{/snippet}

<!-- The data's own text, its hidden characters marked; text a format wrote (a date, a number) is shown
     as it is, since Intl's own narrow spaces are no news. -->
{#snippet own(s: string)}
	{#if icu}{@render message(s)}{:else}{@render marked(s)}{/if}
{/snippet}

{#snippet marked(s: string)}
	{#if hasMarks}{@render hiddenText(s)}{:else}{s}{/if}
{/snippet}

<!-- prettier-ignore -->
{#snippet message(s: string)}{#each icuTokens(s) as p, i (i)}{#if p.kind}<span class="au-syntax-{p.kind}">{@render marked(p.text)}</span>{:else}{@render marked(p.text)}{/if}{/each}{/snippet}

{#snippet copy()}
	<button
		class="copy code-tool"
		onclick={(e) => {
			copyText(f.text, e.currentTarget);
		}}
		{@attach tooltip(() => t('value.copyAsWritten'))}
	>
		{t('common.copy')}
	</button>
{/snippet}

{#snippet shown()}
	{#if cutHere}
		<!-- The value cut-short JSON stopped inside: a mark says it may be incomplete. -->
		<span class="au-cut-value">
			<CutMark label={t('value.cutValue')} />
		</span>
	{/if}
	{#if summary && (f.aria || f.code)}
		<!-- Wraps anywhere: in a table it takes the room the column gets, two lines at most. The badge follows
		     the last word, or ends the second line (end-badge.ts). -->
		<span
			class={['lines-2 glimpse', { mono: !!f.code }]}
			{@attach watchCut}
			{@attach endsInBadge}
		>
			<span class="words">{glimpse}</span>
			{@render label(f.aria?.caption ?? f.code!.caption)}
		</span>
	{:else if summary}
		<span
			class="au-text lines-2 pre-wrap"
			{@attach watchCut}
		>
			{f.kind === 'markdown'
				? markdownGlimpse(f.text.slice(0, 2000), (count) =>
						t('value.markdownTable', { count, n: formatCount(count) })
					).slice(0, GLIMPSE)
				: f.text.slice(0, GLIMPSE)}
		</span>
	{:else if markup}
		<!-- A markdown table's cell, as written: `**GitLens**` bold, a link a link. -->
		<Markdown text={markup} />
	{:else if f.warning}
		<!-- A value with something wrong: a mark says so, its tooltip what. In fixed width, what is left of one that came
		     damaged. -->
		<span class="au-damaged">
			<span
				class="warning"
				role="img"
				{@attach tooltip(() => f.warning)}
				aria-label={f.warning}
			>
				<IconTriangleAlert
					class="line-icon"
					aria-hidden="true"
				/>
			</span>
			<span class={['damaged-text', { mono: f.text !== value }]}>{f.text}</span>
		</span>
	{:else if key === '$ref' && typeof value === 'string'}
		<!-- A $ref beside other fields (JSON Schema allows a description next to it). -->
		<RefLink
			ref={value}
			{path}
			{depth}
		/>
	{:else if f.kind === 'null'}
		<!-- The text "null" reads the same: only its look says it is none. -->
		<span
			class="au-null"
			role={value === null ? 'img' : undefined}
			aria-label={value === null ? t('value.nullSaid') : undefined}
		>
			{f.text}
		</span>
	{:else if f.kind === 'boolean'}
		{const yes = $derived(!!f.yes)}
		<!-- A mark reads faster down a column than words; the words stay for copying and screen readers. -->
		<span
			class={['au-boolean', { 'au-boolean-yes': yes }]}
			{@attach tooltip(() => String(value))}
		>
			<SpriteIcon
				name={yes ? 'check' : 'x'}
				class="mark"
			/>
			<span class="sr-only">{f.text}</span>
		</span>
	{:else if f.kind === 'chip'}
		<Chip
			text={f.text}
			tone={f.tone as Tone}
			title={f.title}
			value={typeof value === 'string' ? value : undefined}
		/>
	{:else if f.kind === 'link'}
		<!-- In a cell, an address takes the room the column gets, and only too narrow is it cut:
		     "services.odata.org/V2/…/Orders(10248)", as the plain values below are; one with no end
		     to keep is cut at the end. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -- an address the data holds, never an app route -->
		<a
			class={[
				'au-link',
				'url-link',
				clamp && 'cut',
				clamp && tail !== undefined && 'au-ellipsis'
			]}
			href={f.href}
			{@attach tooltip(() => f.title)}
			data-titled={tail !== undefined && f.title ? '' : undefined}
			data-end={tail ? f.text.slice(-tail) : undefined}
			{@attach tail !== undefined && ellipsis}
			target="_blank"
			rel="noreferrer noopener"
		>
			{#if clamp}
				<span class="cut-text">{@render own(f.text)}</span>
			{:else}
				{@render own(f.text)}
			{/if}
		</a>
	{:else if Plugged}
		<!-- Made again for another value: a table reuses its cells from page to page, and a plugin's
		     view keeps what it does itself (a sound playing) for the value it was made for. -->
		{#key value}
			<Plugged
				{f}
				{key}
				{value}
				{parent}
				{path}
				{fieldOptions}
				{depth}
				{clamp}
				{summary}
				{open}
			/>
		{/key}
	{:else if f.kind === 'image' && (f.inline || beside.url || webImage)}
		<!-- An image in the data itself, read from beside it, or from the web once the reader
	     allowed that: it grows in place. -->
		{const still = $derived(large && !reduced && !showFull)}
		<!-- Large and already at its own size, a click has nothing more to show. -->
		<button
			class={['au-image au-inline-image image-box', large && 'au-image-large']}
			disabled={still}
			aria-expanded={still ? undefined : showFull}
			data-wide={showFull || undefined}
			{@attach tooltip(() =>
				still
					? undefined
					: t(showFull ? 'value.clickToShrink' : 'value.clickToEnlarge')
			)}
			onclick={() => (showFull = !showFull)}
		>
			<img
				src={f.inline || webImage ? f.href : beside.url}
				alt={key ?? ''}
				referrerpolicy={webImage ? 'no-referrer' : undefined}
				loading={webImage ? 'lazy' : undefined}
				onerror={webImage ? () => (webFailed = true) : undefined}
				class={[
					'image',
					{
						whole: showFull && !large,
						fit: large && !showFull,
						'own-size': large && showFull
					}
				]}
				{@attach large && fitted}
			/>
			<span class="image-size">
				{f.text}
			</span>
		</button>
	{:else if f.kind === 'image' && f.local}
		<!-- A path to an image beside the data, while it's read, or with no folder to read it from. -->
		<span
			class="au-image au-image-local image-name"
			{@attach tooltip(() => besideTitle)}
		>
			<IconImage
				class="icon"
				aria-hidden="true"
			/>
			<span class="file-name">{f.text}</span>
		</span>
	{:else if f.kind === 'image'}
		<!-- An image online: never fetched, since opening a file mustn't reach the internet (it
	     would tell the server who looked, and when). The link opens it in the browser. -->
		<a
			class="au-image au-image-link url-link image-name"
			href={f.href}
			target="_blank"
			rel="noreferrer noopener"
			{@attach tooltip(() =>
				offersWeb(s.webMedia) && images
					? `${t('webMedia.privacy')} ${t('value.imageNotLoadedOffer', { url: f.title ?? f.href ?? '' })}`
					: t('value.imageNotLoaded', { url: f.title ?? f.href ?? '' })
			)}
		>
			<IconImage
				class="icon"
				aria-hidden="true"
			/>
			<span class="file-name">{f.text}</span>
		</a>
		<!-- One that failed to load stays a link, not offered again. -->
		{#if offersWeb(s.webMedia) && images && f.href && !webFailed}
			<WebImageWaiting
				{images}
				url={f.href}
				{built}
			/>
		{/if}
	{:else if f.kind === 'email'}
		<a
			class="au-email link"
			href={f.href}
		>
			{@render own(f.text)}
		</a>
	{:else if f.kind === 'color'}
		<span class="au-color color">
			<span
				class="sample"
				style:background-color={f.text}
			></span>
			<span>{f.text}</span>
		</span>
	{:else if f.kind === 'json'}
		<div class="au-json-string json-string">
			{#if badge}
				<div class="encoding-row">
					<!-- The badge shows the value as written in the file, and hides it again. A span acting
					     as the button: a <button> centers its content its own way, which moves the pill
					     off the line the badge's own rules align it to. -->
					<span
						class="badge encoding raw-toggle info kind"
						role="button"
						tabindex="0"
						aria-pressed={showFull}
						{@attach tooltip(() => badge.title)}
						onclick={() => (showFull = !showFull)}
						onkeydown={(e) => {
							if (e.key !== 'Enter' && e.key !== ' ') return;
							e.preventDefault();
							showFull = !showFull;
						}}
					>
						{badge.text}
					</span>
				</div>
			{/if}
			{#if badge && showFull}
				<div class="raw">
					{f.text}
				</div>
			{/if}
			<JsonDocument
				value={f.parsed}
				{key}
				{path}
				fieldOptions={{ ...fieldOptions, format: undefined }}
				depth={depth + 1}
			/>
		</div>
	{:else if f.kind === 'code' && f.code}
		<!-- Code in a string: a label and a one-line glimpse; opened, laid out one line each. -->
		<div class="au-code opener-box">
			{#if codeOpen}
				{@render label(f.code.caption)}
			{:else}
				<button
					class="headline opener"
					aria-expanded={showFull}
					onclick={() => (showFull = !showFull)}
				>
					{@render closed(f.code.caption, f.text.slice(0, 200), true)}
				</button>
			{/if}
			{#if showFull || codeOpen}
				<div class="opened">
					<div
						class="code-frame"
						{@attach codeBlockTools}
					>
						<!-- eslint-disable svelte/no-at-html-tags -- syntaxHtml's output: the text escaped, spans of ours around it -->
						<pre
							class={[
								'code-block',
								'source',
								open && 'tall',
								wholeCode && 'whole'
							]}
							{@attach (node) => {
								void codeHtml;
								return decodedToggles(node);
							}}
							{@attach (node) => {
								void codeHtml;
								return markTips(node);
							}}>{@html codeHtml}</pre>
						<!-- eslint-enable svelte/no-at-html-tags -->
						<div class="code-tools">{@render copy()}</div>
					</div>
				</div>
			{/if}
		</div>
	{:else if f.kind === 'aria' && f.aria}
		<!-- An accessibility tree: a label and its headings; opened, the outline. -->
		<div class="au-aria opener-box">
			{#if open}
				<span {@attach tooltip(() => f.title)}>
					{@render label(f.aria.caption)}
				</span>
			{:else}
				<button
					class="headline opener"
					aria-expanded={showFull}
					{@attach tooltip(() => f.title)}
					onclick={() => (showFull = !showFull)}
				>
					{@render closed(f.aria.caption, f.aria.glimpse)}
				</button>
			{/if}
			{#if showFull || open}
				<div class="opened">
					<div class={['tree', 'source', open && 'tall']}>
						<AriaTree nodes={f.aria.nodes} />
					</div>
					{@render copy()}
				</div>
			{/if}
		</div>
	{:else if f.kind === 'markdown'}
		<Markdown text={f.text} />
	{:else if tail !== undefined}
		<!-- Too narrow, it reads "3f2a8c4e-9…41ab07": the whole value truncated, its end repeated
	     beside it (see ellipsis.ts and .au-ellipsis in hooks.css). -->
		<span
			class="au-{f.kind} au-ellipsis cut"
			{@attach tooltip(() => f.title)}
			data-titled={f.title ? '' : undefined}
			data-end={tail ? f.text.slice(-tail) : undefined}
			{@attach ellipsis}
		>
			<!-- Wrapping anywhere lets the column narrow, as a long ID does elsewhere; one line shows. -->
			<span class="cut-text">
				{@render own(f.text)}
			</span>
		</span>
	{:else if plainText && (open || (s.edit && !clamp && f.text.length <= WHOLE))}
		<!-- While values are changed, a text shows whole: where a click lands in it is where its field starts. -->
		<svelte:element
			this={textTag}
			{...linkTo}
			class={['au-text pre-wrap', f.href && 'url-link']}
			{@attach tooltip(() => (f.href ? f.title : undefined))}
		>
			{@render own(f.text)}
		</svelte:element>
	{:else if clamp && plainText && f.text.length > LONG_TEXT}
		<!-- In a table cell: two lines, so one long column doesn't make every row tall. The cell opens
		     the rest below; a tile's title, which has no such place, tells it on hover. -->
		<svelte:element
			this={textTag}
			{...linkTo}
			class={['au-text pre-wrap cell-text lines-2', f.href && 'url-link']}
			{@attach marksCut ? watchCut : whenCut(() => f.text.slice(0, 2000))}
		>
			{@render own(cutText(f.text, GLIMPSE))}
		</svelte:element>
	{:else if f.kind === 'multiline' || f.text.length > LONG}
		{const head = $derived(cutText(f.text, LONG))}
		{const rest = $derived(charsAfter(f.text, head.length))}
		<svelte:element
			this={textTag}
			{...linkTo}
			class={[
				'au-text pre-wrap',
				{ mono: f.kind === 'code', 'url-link': f.href }
			]}
		>
			{@render own(showFull ? f.text : head)}
		</svelte:element>
		{#if f.text.length > LONG}
			<button
				class="link more"
				onclick={() => (showFull = !showFull)}
			>
				{showFull
					? t('value.showLess')
					: t('value.moreChars', { count: rest, n: String(rest) })}
			</button>
		{/if}
	{:else}
		<!-- A value with a link (a map for coordinates, tel: for a phone) keeps its look, underlined. -->
		<svelte:element
			this={textTag}
			{...linkTo}
			class={[
				// An IP address looks as an ID does.
				`au-${f.kind === 'ip' ? 'plain' : f.kind}`,
				f.href && 'url-link',
				f.align && 'au-aligned',
				// IDs stay on one line; a long one (a key path, a $ref) wraps anywhere instead of spilling.
				(f.kind === 'plain' || f.kind === 'ip')
					&& f.text.length > 32
					&& 'long-id',
				f.tone === 'bad' && 'bad-value',
				f.tone === 'good' && 'good-value',
				// Code the options asked for, in no language it knows: as written, in the code font.
				f.kind === 'code' && 'code-text'
			]}
			{@attach tooltip(() => f.title)}
		>
			{@render own(f.text)}
		</svelte:element>
	{/if}
{/snippet}

<!-- The `text` option: a heading or emphasis, as hook classes (hooks.css). A heading in a table cell
     only looks like one: a heading per row would flood a screen reader's list of them. -->
{#if textClass}
	<svelte:element
		this={level && !clamp ? `h${level}` : 'span'}
		class={textClass}
	>
		{@render shown()}
	</svelte:element>
{:else if f.hidden}
	<!-- What the file's sender hid in Excel: shown, and told apart. -->
	<span
		class="au-hidden-in-file"
		{@attach tooltip(() => t('document.hiddenValue'))}
	>
		{@render shown()}
	</span>
{:else}
	{@render shown()}
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-damaged {
			display: inline-flex;
			min-width: 0;
			align-items: baseline;
			gap: 0.25rem;
		}
		.warning {
			flex-shrink: 0;
			color: var(--color-warn);
		}
		.damaged-text {
			min-width: 0;
			overflow-wrap: anywhere;
		}
		.kind {
			flex-shrink: 0;
			font-size: 0.625rem;
			font-weight: 600;
			letter-spacing: 0.025em;
			text-transform: uppercase;
		}
		/* The badge naming what the JSON came as, and the button that shows it as written. */
		.encoding-row {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem 0.5rem;
			margin-bottom: 0.25rem;
		}
		/* A badge that shows the raw text: pressable, pressed while it shows. */
		.raw-toggle {
			cursor: pointer;
			@media (hover: hover) {
				&:hover {
					filter: brightness(0.95);
				}
			}
			&[aria-pressed='true'] {
				box-shadow: inset 0 0 0 1px currentColor;
			}
		}
		.opened > .copy {
			position: absolute;
			top: 0.375rem;
			right: 0.375rem;
		}
		.headline {
			display: flex;
			max-width: 100%;
			min-width: 0;
			align-items: baseline;
			gap: 0.5rem;
		}
		.opener {
			text-align: start;
		}
		.glimpse {
			overflow-wrap: anywhere;
			min-width: 0;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.lines-2.glimpse {
			position: relative;
			/* The badge is a little taller than a line: it takes that from around the lines, not from the row. */
			padding-block: 1px;
			margin-block: -1px;
			& > .kind {
				margin-block: -0.25rem;
				font-family: var(--font-sans);
			}
			/* Leaves the badge's room at the end of the second line alone. */
			&:global([data-clipped='beside']) {
				&::before {
					content: '';
					width: calc(var(--badge-width) + 0.375rem);
					height: 2lh;
					float: inline-end;
					shape-outside: inset(1lh 0 0 0);
				}
				& > .kind {
					position: absolute;
					inset: auto 0 0 auto;
					margin: 0;
				}
			}
			/* No room beside the badge: the text ends on the first line, and the badge has the second. */
			&:global([data-clipped='under']) {
				display: block;
				& > .kind {
					display: block;
					width: fit-content;
					margin-block: -1px;
				}
			}
		}
		.glimpse:global([data-clipped='under']) > .words {
			display: -webkit-box;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.lines-2 {
			display: -webkit-box;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.mono {
			font-family: var(--font-mono);
		}
		.pre-wrap {
			white-space: pre-wrap;
			/* Text with no space to break at (a key, a hash) breaks at the edge instead of running past it.
			   A table cell's glimpse is left out: its column would narrow to a letter. */
			&:not(.lines-2) {
				overflow-wrap: anywhere;
			}
		}
		.au-boolean :global(.mark) {
			width: 1.1em;
			height: 1.1em;
		}
		.image-box {
			display: inline-flex;
			max-width: 100%;
			flex-direction: column;
			align-items: flex-start;
			gap: 0.25rem;
			text-align: start;
		}
		/* A checkerboard behind it, so a transparent image's edges show. */
		.image {
			height: 2.5rem;
			max-width: 10rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-sm);
			background-image: repeating-conic-gradient(
				var(--color-line) 0 25%,
				transparent 0 50%
			);
			background-size: 12px 12px;
			object-fit: contain;
			&.whole {
				height: auto;
				max-height: 24rem;
				max-width: 100%;
			}
			/* The whole image in the pane's width and most of its height (the viewport's outside
			   a size container), the details starting below it. */
			&.fit {
				height: auto;
				max-height: max(12rem, 70cqh);
				max-width: 100%;
			}
			&.own-size {
				height: auto;
				max-width: none;
			}
		}
		/* Its own row's width, scrolling sideways at its own size. */
		.au-image-large {
			display: flex;
			width: 100%;
			overflow-x: auto;
		}
		.image-size {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			white-space: nowrap;
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
		}
		.image-name {
			display: inline-flex;
			max-width: 100%;
			align-items: center;
			gap: 0.375rem;
		}
		.image-name :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
			flex-shrink: 0;
			color: var(--color-muted);
		}
		.file-name,
		.peek {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.color {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.sample {
			display: inline-block;
			width: 0.875rem;
			height: 0.875rem;
			border: 1px solid color-mix(in oklab, var(--color-black) 10%, transparent);
			border-radius: var(--radius-sm);
		}
		.json-string {
			margin-top: 0.5rem;
		}
		.more {
			margin-inline-start: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.raw {
			margin-bottom: 0.25rem;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			word-break: break-all;
			color: var(--color-muted);
		}
		.opener-box {
			min-width: 0;
		}
		.opened {
			position: relative;
			margin-top: 0.25rem;
		}
		.source {
			max-height: 24rem;
			&.tall {
				max-height: 70vh;
			}
			/* The whole document: all of it, the pane scrolling it. */
			&.whole {
				max-height: none;
			}
		}
		.tree {
			overflow: auto;
			padding: 0.75rem;
			border-radius: var(--radius-lg);
			background-color: var(--color-surface);
			box-shadow: 0 0 0 1px var(--color-line);
		}
		.cut {
			display: inline-flex;
			max-width: 100%;
			vertical-align: bottom;
		}
		.cut-text {
			display: -webkit-box;
			min-width: 2ch;
			overflow: hidden;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 1;
			line-clamp: 1;
			word-break: break-all;
			white-space: normal;
		}
		.cell-text {
			max-width: 100%;
			/* Its own text's side: right for Arabic or Hebrew (hooks.css, .au-text). */
			text-align: start;
		}
		.long-id {
			overflow-wrap: anywhere;
			white-space: normal;
		}
		.bad-value {
			color: var(--color-bad);
		}
		.good-value {
			color: var(--color-good);
		}
		.code-text {
			font-family: var(--font-mono);
			font-size: 0.9em;
			/* As written: its lines and indents are the code's. */
			white-space: pre-wrap;
		}
	}
</style>
