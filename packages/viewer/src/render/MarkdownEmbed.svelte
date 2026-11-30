<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- a link the document's text holds, to a file beside it, never an app route */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatBytes } from '@arbitrary-ui/core/infer/bytes-and-rates';
	import { maskValue } from '@arbitrary-ui/core/infer/mask';
	import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import {
		EMBED_MAX_BYTES,
		type MarkdownEmbed
	} from '@arbitrary-ui/core/infer/markdown-embeds';
	import { extensionOf } from '@arbitrary-ui/core/input/file-name';
	import { untrack } from 'svelte';
	import { setSettings, settings, type RenderSettings } from './context';
	import { inBackground } from './in-background';
	import { localFileProblem } from './local-file-note';
	import { loadEmbed, readerFrom, type EmbedState } from './markdown-embed';
	import MarkdownData from './MarkdownData.svelte';
	import MarkdownDocument from './MarkdownDocument.svelte';

	/**
	 * Renders a link that embeds the file it names (`[Timings](timings.csv "embed")`): the file's data as
	 * it would show opened alone, under the link as its caption, or a markdown file's text. The file's own
	 * options and its aui file's apply, the document's over them. A file that can't show leaves the link,
	 * saying why; so does `link`, an embed inside a file another embeds.
	 */
	let {
		block,
		path,
		link = false
	}: { block: MarkdownEmbed; path: Path; link?: boolean } = $props();

	const s = settings();
	let read = $state.raw<EmbedState>({ kind: 'loading' });
	/**
	 * Holds the place and the file's path as text: the effect reads the file again only when either
	 * changes, not each time the document is read again (each edit to its text makes new blocks).
	 */
	const place = $derived(JSON.stringify(path));
	const file = $derived(block.path);
	$effect(() => {
		const under = JSON.parse(place) as Path;
		const embed = { path: file };
		read = { kind: 'loading' };
		if (link) return;
		let gone = false;
		// The host's reader, the document's text and the locale are read as they are now: a host may
		// pass them anew with each reading of the document.
		const [localFile, own, locale] = untrack(() => [
			s.localFile,
			s.text?.text,
			s.format.locale
		]);
		inBackground(
			loadEmbed(localFile, embed, under, { own, locale }).then((r) => {
				if (!gone) read = r;
			})
		);
		return () => {
			gone = true;
		};
	});

	/** Holds the options the file brings, under the document's own. */
	const auiOptions = $derived(
		'options' in read && Object.keys(read.options).length
			? { ...read.options, ...s.auiOptions }
			: s.auiOptions
	);
	/** Reads what the embedded file names from its own folder. */
	const localFile = $derived(
		s.localFile && readerFrom(s.localFile, block.path)
	);
	setSettings(
		Object.create(s, {
			auiOptions: { get: () => auiOptions },
			localFile: { get: () => localFile }
		}) as RenderSettings
	);
	/** Holds the file's value with the masks applied, as the document's own values are. */
	const shown = $derived(
		read.kind === 'data' ? maskValue(read.value, auiOptions, path) : undefined
	);
	const shownDoc = $derived(
		read.kind === 'markdown'
			? (maskValue(read.doc, auiOptions, path) as MarkdownDoc)
			: undefined
	);
	/** Says why the file doesn't show, and the link's words saying so; none while it loads or shows. */
	const problem = $derived.by(() => {
		const name = block.caption;
		switch (read.kind) {
			case 'missing':
				return {
					title: localFileProblem(block.path),
					text: t('value.markdownEmbedMissing', { name })
				};
			case 'failed':
				return {
					title: localFileProblem(block.path, read.reason),
					text: t('value.markdownEmbedUnreadable', { name })
				};
			case 'large':
				return {
					title: t('value.markdownEmbedTooLargeTitle', {
						path: block.path,
						size: formatBytes(read.size, s.format.locale),
						limit: formatBytes(EMBED_MAX_BYTES, s.format.locale)
					}),
					text: t('value.markdownEmbedTooLarge', { name })
				};
			default:
				return undefined;
		}
	});
</script>

{#if link || read.kind === 'self'}
	<p class="au-markdown-embed text">
		<a href={block.href}>{block.caption}</a>
	</p>
{:else if problem}
	<p class="au-markdown-embed text">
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
		class="au-markdown-embed"
		aria-busy={read.kind === 'loading'}
	>
		<figcaption class="caption">
			<a href={block.href}>{block.caption}</a>
		</figcaption>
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
