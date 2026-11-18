<script lang="ts">
	import type { DocSource } from './render/schema-check.svelte';
	import type { Hints } from '@arbitrary-ui/core/infer/hints';
	import {
		locate,
		pathAt,
		type TextFormat
	} from '@arbitrary-ui/core/infer/locate';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import DuplicateKeys from './render/DuplicateKeys.svelte';
	import { untrack } from 'svelte';
	import type { Reveal } from './render/context';
	import { altClickedValue, readText, withComments } from './source';
	import type { ViewerDoc, ViewerHost } from './types';
	import ValueViewer from './ValueViewer.svelte';
	import SaveViewBar from './render/SaveViewBar.svelte';
	import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';

	/**
	 * A document rendered for any host: reads the text, shows it as the app does, and says where
	 * an Alt+clicked value sits in the text. Text that doesn't parse (mid-edit) leaves the last
	 * good rendering up, with the error above it.
	 */
	let {
		doc,
		host = {},
		reveal,
		revealAt,
		atHeading,
		openSearch,
		scheme
	}: {
		/** The heading a link named in this file, brought into view once it shows. */
		atHeading?: { fragment: string };
		/** Each new one opens the document's search (see ViewerHost.opensSearch). */
		openSearch?: { seq: number };
		doc: ViewerDoc;
		host?: ViewerHost;
		/** A path to bring into view and flash, e.g. the editor's cursor. */
		reveal?: Reveal;
		/**
		 * A place in the text to bring its value into view, e.g. the editor's cursor: found here, in
		 * the format the text was read as. A new place in the same value doesn't flash it again.
		 */
		revealAt?: { offset: number; seq: number };
		/** The element carrying the colour scheme and fonts; unset, the page's html (see ValueViewer). */
		scheme?: HTMLElement;
	} = $props();

	interface Read {
		value: unknown;
		comments?: Hints;
		textFormat: TextFormat;
		/** The text itself, when the value is just that text read as JSON: the schema check copies it instead. */
		source?: DocSource;
		duplicates?: DuplicateKey[];
	}
	/** The last text that parsed, shown while the current one doesn't. Not state: only `read` reads it. */
	let lastGood: Read = { value: undefined, textFormat: 'json' };
	// A derived, not an effect that writes state: an effect writing what the whole document reads
	// makes Svelte walk every reader of it on each new text.
	const read = $derived.by((): Read & { error?: string } => {
		if (doc.value !== undefined)
			return (lastGood = { value: doc.value, textFormat: 'json' });
		try {
			return (lastGood = readText(doc.text, doc.name));
		} catch (e) {
			return { ...lastGood, error: (e as Error).message };
		}
	});
	// The document is never mutated, and deep proxies made walking 100k rows ~100x slower: none here.
	const value = $derived(read.value);
	const comments = $derived(read.comments);
	const textFormat = $derived(read.textFormat);
	const source = $derived(read.source);
	const error = $derived(read.error);
	const duplicates = $derived(read.duplicates);

	const settings = $derived(
		comments
			? { ...doc, schemaHints: withComments(comments, doc.schemaHints) }
			: doc
	);

	/** The latest of the two ways to reveal: a path, or a place in the text. */
	let shown = $state<Reveal>();
	$effect(() => {
		if (reveal) shown = reveal;
	});
	/** The path last revealed from a place in the text. */
	let cursorPath: string | undefined;
	$effect(() => {
		if (!revealAt) return;
		const path = pathAt(doc.text, revealAt.offset, textFormat);
		const key = JSON.stringify(path);
		if (key === cursorPath) return;
		cursorPath = key;
		shown = { path, seq: (untrack(() => shown)?.seq ?? 0) + 1 };
	});

	/** What the reader changed in the tables, for a document whose host can save it. */
	let viewEdits = $state.raw<HintEdit[]>([]);
	/** Counts Discards: each makes the rendering anew, as the hints describe it. */
	let run = $state(0);
	// Saved at once if the reader chose so; a short wait gathers a drag or several clicks.
	$effect(() => {
		const edits = viewEdits;
		if (!doc.savesView || !doc.saveView || !edits.length) return;
		const id = setTimeout(() => untrack(() => doc.saveView)?.(edits), 300);
		return () => clearTimeout(id);
	});

	function showInSource(e: MouseEvent) {
		const hit = altClickedValue(e, doc.text, textFormat);
		if (!hit || !host.showInSource) return;
		e.preventDefault();
		e.stopPropagation();
		host.showInSource(hit.range, hit.path);
	}
</script>

{#if error}
	<p
		class="banner error parse-error"
		role="alert"
	>
		{error}
	</p>
{:else if duplicates}
	<DuplicateKeys
		{duplicates}
		locale={doc.format.locale}
		onreveal={host.showInSource
			? (path) => host.showInSource?.(locate(doc.text, path, textFormat), path)
			: undefined}
	/>
{/if}
{#if doc.saveView && viewEdits.length && !doc.savesView}
	<SaveViewBar
		onsave={() => doc.saveView?.(viewEdits)}
		onalways={() => doc.saveView?.(viewEdits, true)}
		ondiscard={() => run++}
	/>
{/if}
<div
	class:stale={error}
	onclickcapture={showInSource}
>
	{#key run}
		<ValueViewer
			{value}
			{settings}
			reveal={shown}
			markPaths
			log={textFormat === 'log'}
			{source}
			{scheme}
			localFile={host.localFile}
			webMedia={doc.webMedia}
			maximizable={!host.fillsWindow}
			searchOpener={!host.opensSearch}
			{openSearch}
			onviewedits={doc.saveView ? (e) => (viewEdits = e) : undefined}
			openLink={host.openLink}
			{atHeading}
			ongo={host.showInSource
				? (path) =>
						host.showInSource?.(locate(doc.text, path, textFormat), path)
				: undefined}
			view={doc.view}
		/>
	{/key}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.parse-error {
			font-family: var(--font-mono);
		}
		/* The last good rendering, while the text doesn't parse. */
		.stale {
			opacity: 0.5;
		}
	}
</style>
