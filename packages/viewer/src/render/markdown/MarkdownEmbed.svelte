<script lang="ts">
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
	import {
		holdsMasked,
		masked,
		placedOptions
	} from '@arbitrary-ui/core/infer/as-shown';
	import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import { type MarkdownEmbed } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import SchemaNote from '../SchemaNote.svelte';
	import { extensionOf } from '@arbitrary-ui/core/input/file-name';
	import {
		notShownWarnings,
		warningLine
	} from '@arbitrary-ui/core/input/file-warnings';
	import { untrack } from 'svelte';
	import {
		pathAttr,
		markNotInPlace,
		setSettings,
		settings,
		type RenderSettings
	} from '../context';
	import { AsyncValue } from '../async-value.svelte';
	import { localFileProblem } from '../local-file-note';
	import {
		embedUnder,
		loadEmbed,
		overEmbed,
		readerFrom,
		type EmbedBeside,
		type EmbedState
	} from './markdown-embed';
	import { EmbedCheck } from './embed-check.svelte';
	import SchemaUnchecked from '../SchemaUnchecked.svelte';
	import { scopedCss } from '../web-css';
	import { enclosingWebImages } from '../web-images.svelte';
	import { styleParent } from '../shadow';
	import { embedShift, opensWithHeading } from './markdown-contents';
	import MarkdownData from './MarkdownData.svelte';
	import MarkdownDocument from './MarkdownDocument.svelte';

	/**
	 * Renders a link that embeds the file it names (`[Timings](timings.csv "embed")`): the file's data as
	 * it would show opened alone, under the link as its caption, or a markdown file's text. The file's own
	 * options and its aui file's apply, the document's over them; its schema names and checks its values,
	 * and its CSS restyles it alone. A file that can't show leaves the link, saying why; so does `link`,
	 * an embed inside a file another embeds.
	 *
	 * A markdown file reads as a section of the document: its headings sit a level under `above`, and
	 * the heading it opens with, made a link to it, stands in for the caption.
	 */
	let {
		block,
		path,
		link = false,
		above = 0,
		onshown
	}: {
		block: MarkdownEmbed;
		path: Path;
		link?: boolean;
		/** Holds the level of the document's heading above the embed, 0 for none. */
		above?: number;
		/** Hears of the markdown file it shows and where, and of none once it stops, for the outline. */
		onshown?: (file?: { doc: MarkdownDoc; root: HTMLElement }) => void;
	} = $props();

	const s = settings();
	/**
	 * Holds the place and the file's path as text: the file is read again only when either changes,
	 * not each time the document is read again (each edit to its text makes new blocks).
	 */
	const place = $derived(stringify(path));
	const file = $derived(block.path);
	const loaded = new AsyncValue(
		() => {
			const under = JSON.parse(place) as Path;
			const embed = { path: file };
			if (link) return undefined;
			const language = uiLanguage();
			// The host's reader, the document's text and the locale are read as they are now: a host may
			// pass them anew with each reading of the document.
			const [localFile, own, locale] = untrack(() => [
				s.localFile,
				s.text?.text,
				s.format.locale
			]);
			return loadEmbed(localFile, embed, under, { own, locale, language });
		},
		{ report: false }
	);
	/** Holds what reading the file came to; a read that threw says why, as one that failed does. */
	const read: EmbedState = $derived(
		loaded.error === undefined
			? (loaded.current ?? { kind: 'loading' })
			: { kind: 'failed', reason: messageOf(loaded.error) }
	);

	/** Holds the options the file brings, under the document's own: placed in it too, where it is markdown. */
	const auiOptions = $derived.by(() => {
		const all =
			'options' in read && Object.keys(read.options).length
				? overEmbed(read.options, s)
				: s.auiOptions;
		return read.kind === 'markdown' ? placedOptions(read.doc, all, path) : all;
	});
	/** Reads what the embedded file names from its own folder. */
	const localFile = $derived(
		s.localFile && readerFrom(s.localFile, block.path)
	);
	const beside = $derived('beside' in read ? read.beside : undefined);
	/** Holds what its schema says, under the document's schema options, as for a file opened alone. */
	const schemaOptions = $derived(
		beside && Object.keys(beside.schemaOptions).length
			? { ...beside.schemaOptions, ...s.schemaOptions }
			: s.schemaOptions
	);
	const check = new EmbedCheck(
		s,
		() => path,
		() =>
			read.kind === 'data'
				? {
						value: read.value,
						schema: read.beside.schema,
						files: read.beside.schemaFiles
					}
				: { value: undefined }
	);
	markNotInPlace({
		why: () => t('table.editEmbedded', { file: block.path })
	});
	setSettings(
		Object.create(s, {
			auiOptions: { get: () => auiOptions },
			embeddedData: { get: () => shownDoc ?? shown },
			localFile: { get: () => localFile },
			masks: { get: () => s.masks || masksOwn() },
			schemaOptions: { get: () => schemaOptions },
			...check.settings()
		}) as RenderSettings
	);
	/** Names this embed for its CSS, which reaches only inside it. */
	const uid = $props.id();
	const images = enclosingWebImages();
	const sheet = $derived(
		beside?.css?.trim()
			? scopedCss(
					`.au-markdown-embed[data-au-embed="${uid}"]`,
					beside.css,
					images?.stylesLoad ?? []
				)
			: undefined
	);
	images?.hold(() =>
		(sheet?.blocked ?? []).map((url) => ({ url, styles: true }))
	);
	$effect(() => {
		if (!sheet || !figure) return;
		const el = document.createElement('style');
		el.dataset.arbitraryUi = 'embed';
		el.textContent = sheet.css;
		styleParent(figure).append(el);
		return () => el.remove();
	});
	/** Applies the masks the file has opened alone, then the document's, as to its own values: neither lifts the other. */
	const asShown = (value: unknown, beside: EmbedBeside) =>
		masked(masked(value, beside.masks), s.auiOptions, path);
	const shown = $derived(
		read.kind === 'data' ? asShown(read.value, read.beside) : undefined
	);
	const shownDoc = $derived(
		read.kind === 'markdown'
			? (asShown(read.doc, read.beside) as MarkdownDoc)
			: undefined
	);
	/** Tells whether masks, its own or the document's, cover any of the file's values. */
	const masksOwn = () => {
		const value = shownDoc ?? shown;
		return (
			'beside' in read
			&& (holdsMasked(value, read.beside.masks)
				|| holdsMasked(value, s.auiOptions, path))
		);
	};
	// The find searches what shows here with the document, and names it by the file.
	$effect(() => {
		const value = shownDoc ?? shown;
		if (!('options' in read) || !s.embedded) return;
		const at = JSON.parse(place) as Path;
		const brought = read.options;
		const embedded = {
			path: at,
			file,
			value,
			masks: masksOwn,
			unusedMasks: read.beside.unusedMasks,
			titled,
			get auiOptions() {
				return embedUnder(brought, s);
			},
			schemaOptions: read.beside.schemaOptions
		};
		return untrack(() => s.embedded!.add(embedded));
	});
	const shift = $derived(shownDoc ? embedShift(above, shownDoc) : 0);
	/** Tells whether the file's own first heading names it, in place of the caption. */
	const titled = $derived(!!shownDoc && opensWithHeading(shownDoc));

	const captionPath = $derived(pathAttr(s, [...path.slice(0, -1), 'caption']));

	let figure = $state<HTMLElement>();
	$effect(() => {
		const root = figure?.querySelector<HTMLElement>(':scope > article');
		if (!shownDoc || !root || !onshown) return;
		const report = onshown;
		report({ doc: shownDoc, root });
		return () => report();
	});

	/** Says why the file doesn't show, and the link's words saying so; none while it loads or shows. */
	const problem = $derived.by(() => {
		const name = block.caption;
		switch (read.kind) {
			case 'missing':
				return {
					title: localFileProblem(s, block.path),
					text: t('value.markdownEmbedMissing', { name })
				};
			case 'failed':
				return {
					title: localFileProblem(s, block.path, read.reason),
					text: t('value.markdownEmbedUnreadable', { name })
				};
			case 'large':
				return {
					title: t('value.markdownEmbedTooLargeTitle', {
						path: block.path,
						size: formatBytes(read.size, s.format.locale),
						limit: formatBytes(read.limit, s.format.locale)
					}),
					text: t('value.markdownEmbedTooLarge', { name })
				};
			case 'slow':
				return {
					title: t('value.markdownEmbedSlowTitle', { path: block.path }),
					text: t('value.markdownEmbedSlow', { name })
				};
			case 'unreadableKind':
				return {
					title: t('value.markdownEmbedKindTitle', { path: block.path }),
					text: t('value.markdownEmbedKind', { name })
				};
			default:
				return undefined;
		}
	});
</script>

{#if link || read.kind === 'self'}
	<p
		class="au-markdown-embed text"
		data-path={captionPath}
	>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- a link the document's text holds, to a file beside it, never an app route -->
		<a href={block.href}>{block.caption}</a>
	</p>
{:else if problem}
	<p
		class="au-markdown-embed text"
		data-path={captionPath}
	>
		<a
			class="missing"
			href={block.href}
			title={problem.title}
		>
			{problem.text}
		</a>
	</p>
{:else}
	<figure
		bind:this={figure}
		class="au-markdown-embed"
		data-au-embed={uid}
		aria-busy={read.kind === 'loading'}
		aria-label={titled ? block.caption : undefined}
	>
		{#if !titled}
			<figcaption
				class="caption"
				data-path={captionPath}
			>
				<a href={block.href}>{block.caption}</a>
			</figcaption>
		{/if}
		{#if read.kind === 'data' && read.part}
			<!-- A big file read in part: the caption opens it whole, where Read all is. -->
			<p class="part">
				{t('app.partShown', {
					n: formatCount(read.part.shown, uiLanguage()),
					count: read.part.shown,
					total: formatCount(read.part.total, uiLanguage())
				})}
			</p>
		{/if}
		{#if read.kind === 'data'}
			{#each notShownWarnings(read.read.leftOut, { locale: uiLanguage() }) as w (w.kind)}
				<p class="au-{w.kind} part">{warningLine(w)}</p>
			{/each}
		{/if}
		{#if read.kind === 'data' && read.read.schema}
			<p class="au-schema-left part">
				<SchemaNote left={read.read.schema} />
			</p>
		{/if}
		<SchemaUnchecked unchecked={check.unchecked} />
		{#if read.kind === 'data'}
			<MarkdownData
				block={{
					kind: 'data',
					lang: extensionOf(block.path),
					value: shown,
					...(read.table && { table: true })
				}}
				{path}
			/>
		{:else if shownDoc}
			<MarkdownDocument
				doc={shownDoc}
				{path}
				embedded
				headingShift={shift}
				titleHref={titled ? block.href : undefined}
			/>
		{/if}
	</figure>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-markdown-embed {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.5rem;
			margin: 0;
		}
		p.au-markdown-embed {
			max-width: 80ch;
		}
		.part {
			margin: 0;
			color: var(--color-muted);
			font-size: 0.9em;
		}
		.caption {
			font-weight: 600;
		}
		/* A file that can't show: the link, framed as a missing image is. */
		.missing {
			align-self: flex-start;
			padding: 0 0.3em;
			border: 1px dashed var(--color-line-strong);
			border-radius: 0.25rem;
			color: var(--color-muted);
			font-size: 0.9em;
		}
	}
</style>
