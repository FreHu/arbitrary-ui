<script lang="ts">
	// Links here point at URLs from the user's data, never at app routes.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import { formatCode } from '@arbitrary-ui/core/infer/code';
	import {
		headingLevel,
		type Hint,
		type Path
	} from '@arbitrary-ui/core/infer/hints';
	import { formatValue, type Tone } from '@arbitrary-ui/core/infer/values';
	import { middleTail } from '@arbitrary-ui/core/infer/identifiers';
	import { ellipsis } from './ellipsis';
	import { copyText } from './clipboard';
	import SpriteIcon from './SpriteIcon.svelte';
	import IconImage from '~icons/lucide/image';
	import AriaTree from './AriaTree.svelte';
	import AudioClip from './AudioClip.svelte';
	import Lyrics from './Lyrics.svelte';
	import { FileBeside } from './file-beside.svelte';
	import Chip from './Chip.svelte';
	import { cellMarkup, countFormatter, inOpenApi, settings } from './context';
	import { markdownGlimpse } from '@arbitrary-ui/core/infer/markdown';
	import { openApiHint } from '@arbitrary-ui/core/infer/openapi';
	import JsonDocument from './JsonDocument.svelte';
	import Markdown from './Markdown.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import RefLink from './RefLink.svelte';
	import { everyMinute } from './clock.svelte';
	import { stageDepth } from './playback.svelte';

	let {
		key,
		value,
		parent,
		path,
		hint,
		depth = 0,
		clamp = false,
		summary = false,
		open = false
	}: {
		key?: string;
		value: unknown;
		parent?: unknown;
		path?: Path;
		hint?: Hint;
		depth?: number;
		/** In a table cell: long text shows two lines until clicked, a link one line cut short. */
		clamp?: boolean;
		/**
		 * A glimpse of a value too big for a table's column (see opensBelow), nothing clickable in
		 * it: the cell's button opens the rest in the row below.
		 */
		summary?: boolean;
		/** All of it, already open: that row below. */
		open?: boolean;
	} = $props();

	const s = settings();
	const stage = stageDepth();
	/** A sound's title and artist, from the object holding it: what a full-screen picture names. */
	function songHeading(of: unknown): string | undefined {
		if (typeof of !== 'object' || of === null) return undefined;
		const o = of as Record<string, unknown>;
		const parts = [o.title ?? o.name, o.artist].filter(
			(p): p is string => typeof p === 'string' && !!p
		);
		return parts.length ? parts.join(' · ') : undefined;
	}
	const openApi = inOpenApi();
	const markupOf = cellMarkup();
	const markup = $derived(markupOf(key, value));
	const formatCount = countFormatter();
	const f = $derived.by(() => {
		const formatted = formatValue(
			key,
			value,
			parent,
			s.format,
			openApi() ? openApiHint(key, hint) : hint
		);
		if (formatted.live) everyMinute();
		return formatted;
	});
	let showFull = $state(false);
	/** An image's path beside the data, read from its folder: shown as one in the data is. */
	const beside = new FileBeside(s, () =>
		f.kind === 'image' ? f.local : undefined
	);
	/**
	 * In a table cell, the characters a value too wide for its column keeps after the "…": a path's
	 * or an ID's end unless the `ellipsis` hint says otherwise, none for `end`; undefined where
	 * the value wraps instead.
	 */
	const tail = $derived.by(() => {
		if (!clamp || open || f.href || (f.kind !== 'plain' && f.kind !== 'text'))
			return undefined;
		if (hint?.ellipsis === 'none') return undefined;
		if (hint?.ellipsis === 'end') return 0;
		return middleTail(f.text, hint?.ellipsis === 'middle');
	});
	const level = $derived(headingLevel(hint));
	const textClass = $derived(hint?.text?.map((s) => `au-${s}`).join(' '));
	const LONG = 280;
	/** Shorter than this, a cell's text rarely wraps past two lines, so it isn't made clickable. */
	const CLAMP_FROM = 80;

	const badge = $derived.by((): { text: string; title?: string } => {
		const e = f.encoded;
		if (e?.as === 'jwt') {
			const { alg, typ, kid } = e.header;
			return {
				text: t('value.jwtBadge', { alg: String(alg) }),
				title: t('value.jwtTitle', {
					header: JSON.stringify({ alg, typ, kid })
				})
			};
		}
		return {
			text:
				e?.as === 'base64'
					? t('value.encodedBase64Json')
					: t('value.jsonStringBadge')
		};
	});
</script>

{#snippet label(text: string)}
	<span
		class="shrink-0 rounded bg-tint px-1.5 text-[10px] font-semibold tracking-wide text-ink-soft uppercase"
	>
		{text}
	</span>
{/snippet}

{#snippet copy()}
	<button
		class="absolute top-1.5 right-1.5 rounded border border-line bg-surface px-1.5 text-[10px] text-ink-soft hover:text-ink"
		onclick={(e) => copyText(f.text, e.currentTarget)}
		title={t('value.copyOriginal')}
	>
		{t('common.copy')}
	</button>
{/snippet}

{#snippet shown()}
	{#if summary && (f.aria || f.code)}
		<span class="flex max-w-full min-w-0 items-baseline gap-2">
			{@render label(f.aria?.caption ?? f.code!.caption)}
			<!-- Capped: a table sizes a column to its content, and a page's every heading is a lot. -->
			<span
				class="line-clamp-2 max-w-[40ch] min-w-0 text-xs text-muted"
				class:font-mono={!!f.code}
			>
				{f.aria?.glimpse ?? f.text.slice(0, 200)}
			</span>
		</span>
	{:else if summary}
		<span class="au-text line-clamp-2 whitespace-pre-wrap">
			{f.kind === 'markdown'
				? markdownGlimpse(f.text.slice(0, 2000), (count) =>
						t('value.markdownTable', { count, n: formatCount(count) })
					).slice(0, 600)
				: f.text.slice(0, 600)}
		</span>
	{:else if markup}
		<!-- A markdown table's cell, as written: `**GitLens**` bold, a link a link. -->
		<Markdown text={markup} />
	{:else if key === '$ref' && typeof value === 'string'}
		<!-- A $ref beside other fields (JSON Schema allows a description next to it). -->
		<RefLink
			ref={value}
			{path}
			{depth}
		/>
	{:else if f.kind === 'null'}
		<span class="au-null">{f.text}</span>
	{:else if f.kind === 'bool'}
		{@const yes = !!f.bool}
		<!-- A mark reads faster down a column than words; the words stay for copying and screen readers. -->
		<span
			class="au-bool"
			class:au-bool-yes={yes}
			title={String(value)}
		>
			<SpriteIcon
				name={yes ? 'check' : 'x'}
				class="size-[1.1em]"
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
	{:else if f.kind === 'url'}
		<a
			class="au-url text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent {clamp
				? 'inline-block max-w-[32ch] truncate align-bottom'
				: ''}"
			href={f.href}
			title={f.title}
			target="_blank"
			rel="noreferrer noopener"
		>
			{f.text}
		</a>
	{:else if f.kind === 'lyrics' && f.lyrics}
		<Lyrics lyrics={f.lyrics} />
	{:else if f.kind === 'audio' && f.audio}
		<!-- A player per sound: another song in this place starts afresh, its own waveform, time and
	     picture, not the last one's. -->
		{#key f.audio.src}
			<AudioClip
				sound={f.audio}
				caption={f.text}
				stage={path !== undefined && path.length <= stage + 1}
				heading={songHeading(parent)}
			/>
		{/key}
	{:else if f.kind === 'image' && (f.inline || beside.url)}
		<!-- An image in the data itself, or read from beside it: browsers won't open a data or blob
	     URI as a page, so it grows in place. -->
		<button
			class="au-image au-inline-image inline-flex max-w-full flex-col items-start gap-1 text-left"
			aria-expanded={showFull}
			data-wide={showFull || undefined}
			title={showFull ? t('value.clickToShrink') : t('value.clickToEnlarge')}
			onclick={() => (showFull = !showFull)}
		>
			<img
				src={f.inline ? f.href : beside.url}
				alt={key ?? ''}
				class="rounded border border-line bg-[repeating-conic-gradient(var(--color-neutral-200)_0_25%,transparent_0_50%)] bg-size-[12px_12px] object-contain dark:bg-[repeating-conic-gradient(var(--color-neutral-700)_0_25%,transparent_0_50%)] {showFull
					? 'max-h-96 max-w-full'
					: 'h-10 max-w-40'}"
			/>
			<span class="text-xs whitespace-nowrap text-muted tabular-nums">
				{f.text}
			</span>
		</button>
	{:else if f.kind === 'image' && f.local}
		<!-- A path to an image beside the data, while it's read, or with no folder to read it from. -->
		<span
			class="au-image au-image-local inline-flex max-w-full items-center gap-1.5"
			title={beside.missing
				? t('value.localMissing', { path: f.local })
				: undefined}
		>
			<IconImage
				class="size-3.5 shrink-0 text-muted"
				aria-hidden="true"
			/>
			<span class="min-w-0 truncate">{f.text}</span>
		</span>
	{:else if f.kind === 'image'}
		<!-- An image online: never fetched, since opening a file mustn't reach the internet (it
	     would tell the server who looked, and when). The link opens it in the browser. -->
		<a
			class="au-image au-image-link inline-flex max-w-full items-center gap-1.5 text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
			href={f.href}
			target="_blank"
			rel="noreferrer noopener"
			title={t('value.imageNotLoaded', { url: f.title ?? f.href ?? '' })}
		>
			<IconImage
				class="size-3.5 shrink-0 text-muted"
				aria-hidden="true"
			/>
			<span class="min-w-0 truncate">{f.text}</span>
		</a>
	{:else if f.kind === 'email'}
		<a
			class="au-email text-accent hover:underline"
			href={f.href}
		>
			{f.text}
		</a>
	{:else if f.kind === 'color'}
		<span class="au-color inline-flex items-center gap-1.5 font-mono text-xs">
			<span
				class="inline-block size-3.5 rounded-sm border border-black/10"
				style:background-color={f.text}
			></span>
			<span>{f.text}</span>
		</span>
	{:else if f.kind === 'json'}
		<div class="au-json-string mt-1">
			<span
				class="mb-1 inline-block rounded bg-violet-100 px-1.5 text-[10px] font-semibold tracking-wide text-violet-800 uppercase dark:bg-violet-950 dark:text-violet-300"
				title={badge.title}
			>
				{badge.text}
			</span>
			{#if f.encoded}
				<button
					class="ml-1 text-xs text-accent hover:underline"
					onclick={() => (showFull = !showFull)}
				>
					{showFull ? t('value.hideRaw') : t('value.showRaw')}
				</button>
				{#if showFull}
					<div class="mb-1 font-mono text-xs break-all text-muted">
						{f.text}
					</div>
				{/if}
			{/if}
			<JsonDocument
				value={f.parsed}
				{key}
				{path}
				hint={{ ...hint, format: undefined }}
				depth={depth + 1}
			/>
		</div>
	{:else if f.kind === 'code' && f.code}
		<!-- Code in a string: a label and a one-line glimpse; opened, laid out one line each. -->
		<div class="au-code min-w-0">
			{#if open}
				{@render label(f.code.caption)}
			{:else}
				<button
					class="flex max-w-full min-w-0 items-baseline gap-2 text-left"
					aria-expanded={showFull}
					onclick={() => (showFull = !showFull)}
				>
					{@render label(f.code.caption)}
					{#if !showFull}
						<span class="min-w-0 truncate font-mono text-xs text-muted">
							{f.text.slice(0, 200)}
						</span>
					{/if}
				</button>
			{/if}
			{#if showFull || open}
				<div class="relative mt-1">
					<pre
						class="overflow-auto rounded-lg bg-tint p-3 font-mono text-xs {open
							? 'max-h-[70vh]'
							: 'max-h-96'}">{formatCode(f.text, f.code.lang)}</pre>
					{@render copy()}
				</div>
			{/if}
		</div>
	{:else if f.kind === 'aria' && f.aria}
		<!-- An accessibility tree: a label and its headings; opened, the outline. -->
		<div class="au-aria min-w-0">
			{#if open}
				<span title={f.title}>{@render label(f.aria.caption)}</span>
			{:else}
				<button
					class="flex max-w-full min-w-0 items-baseline gap-2 text-left"
					aria-expanded={showFull}
					title={f.title}
					onclick={() => (showFull = !showFull)}
				>
					{@render label(f.aria.caption)}
					{#if !showFull}
						<span class="min-w-0 truncate text-xs text-muted">
							{f.aria.glimpse}
						</span>
					{/if}
				</button>
			{/if}
			{#if showFull || open}
				<div class="relative mt-1">
					<div
						class="overflow-auto rounded-lg bg-surface p-3 ring-1 ring-line {open
							? 'max-h-[70vh]'
							: 'max-h-96'}"
					>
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
			class="au-{f.kind} au-ellipsis inline-flex max-w-full align-bottom"
			title={f.title}
			data-titled={f.title ? '' : undefined}
			data-end={tail ? f.text.slice(-tail) : undefined}
			{@attach ellipsis}
		>
			<!-- Wrapping anywhere lets the column narrow, as a long ID does elsewhere; one line shows. -->
			<span class="line-clamp-1 min-w-[2ch] break-all whitespace-normal">
				{f.text}
			</span>
		</span>
	{:else if open && (f.kind === 'text' || f.kind === 'multiline')}
		<span class="au-text whitespace-pre-wrap">{f.text}</span>
	{:else if clamp && (f.kind === 'text' || f.kind === 'multiline') && f.text.length > CLAMP_FROM}
		<!-- In a table cell: two lines, so one long column doesn't make every row tall. Click for all of it. -->
		<button
			class="au-text max-w-full text-left whitespace-pre-wrap {showFull
				? 'block'
				: 'line-clamp-2'}"
			aria-expanded={showFull}
			title={showFull ? t('value.clickToShorten') : f.text.slice(0, 2000)}
			onclick={() => (showFull = !showFull)}
		>
			{showFull ? f.text : f.text.slice(0, LONG * 2)}
		</button>
	{:else if f.kind === 'multiline' || f.text.length > LONG}
		<span class="au-text whitespace-pre-wrap">
			{showFull ? f.text : f.text.slice(0, LONG)}
		</span>
		{#if f.text.length > LONG}
			<button
				class="ml-1 text-xs text-accent hover:underline"
				onclick={() => (showFull = !showFull)}
			>
				{showFull
					? t('value.showLess')
					: t('value.moreChars', {
							count: f.text.length - LONG,
							n: String(f.text.length - LONG)
						})}
			</button>
		{/if}
	{:else}
		<!-- A value with a link (a map for coordinates, tel: for a phone) keeps its look, underlined. -->
		<svelte:element
			this={f.href ? 'a' : 'span'}
			href={f.href}
			target={f.href?.startsWith('http') ? '_blank' : undefined}
			rel={f.href?.startsWith('http') ? 'noreferrer noopener' : undefined}
			class={[
				`au-${f.kind}`,
				f.href
					&& 'text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent',
				f.align && 'au-aligned',
				// IDs stay on one line; a long one (a key path, a $ref) wraps anywhere instead of spilling.
				f.kind === 'plain'
					&& f.text.length > 32
					&& 'wrap-anywhere whitespace-normal',
				f.tone === 'bad' && 'text-red-700 dark:text-red-400'
			]}
			title={f.title}
		>
			{f.text}
		</svelte:element>
	{/if}
{/snippet}

<!-- The `text` hint: a heading or emphasis, as hook classes (hooks.css). A heading in a table cell
     only looks like one: a heading per row would flood a screen reader's list of them. -->
{#if textClass}
	<svelte:element
		this={level && !clamp ? `h${level}` : 'span'}
		class={textClass}
	>
		{@render shown()}
	</svelte:element>
{:else}
	{@render shown()}
{/if}
