<script lang="ts">
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import { locate, pathAt } from '@arbitrary-ui/core/infer/locate';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
	import DuplicateKeys from './render/DuplicateKeys.svelte';
	import CsvWarnings from './render/CsvWarnings.svelte';
	import MarkdownAsText from './render/MarkdownAsText.svelte';
	import TooComplex from './render/TooComplex.svelte';
	import { complexityOf } from '@arbitrary-ui/core/infer/too-complex';
	import { markdownCheck } from './render/markdown-check.svelte';
	import { untrack } from 'svelte';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import type { Reveal } from './render/context';
	import {
		altClickedValue,
		readAsText,
		readText,
		withComments,
		type ReadText
	} from './source';
	import type { ViewerDoc, ViewerHost } from './types';
	import type { DocSource } from './render/doc-source';
	import ValueViewer from './ValueViewer.svelte';
	import SaveViewBar from './render/SaveViewBar.svelte';
	import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
	import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';

	/**
	 * Renders a document for any host: reads the text, shows it as the app does, and says where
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
		ownSearch = true,
		onread,
		scheme
	}: {
		/** Shows the document's own search; off where the host searches it from a box of its own. */
		ownSearch?: boolean;
		/**
		 * Receives the document each time its text is read anew, with text that parses to it (see
		 * DocSource): for a host that searches it from a box of its own.
		 */
		onread?: (value: unknown, source?: DocSource) => void;
		/** Brings into view the heading a link named in this file, once it shows. */
		atHeading?: { fragment: string };
		/** Each new one opens the document's search (see ViewerHost.opensSearch). */
		openSearch?: { seq: number };
		doc: ViewerDoc;
		host?: ViewerHost;
		/** Names a path to bring into view and flash, e.g. the editor's cursor. */
		reveal?: Reveal;
		/**
		 * Names a place in the text to bring its value into view, e.g. the editor's cursor: found here, in
		 * the format the text was read as. A new place in the same value doesn't flash it again.
		 */
		revealAt?: { offset: number; seq: number };
		/** Points to the element carrying the color scheme and fonts; unset, the page's html (see ValueViewer). */
		scheme?: HTMLElement;
	} = $props();

	type Read = Omit<ReadText, 'parsed'>;
	/** Holds the last text that parsed, shown while the current one doesn't. Not state: only `read` reads it. */
	let lastGood: Read = { value: undefined, textFormat: 'json' };
	// Derives it rather than writing state from an effect: an effect writing what the whole document reads
	// makes Svelte walk every reader of it on each new text.
	const read = $derived.by((): Read & { error?: string } => {
		if (doc.value !== undefined)
			return (lastGood = { value: doc.value, textFormat: 'json' });
		// A long markdown text is first timed in a worker: reading one on the page could freeze it.
		const verdict = markdownCheck.verdict(doc.text, doc.name);
		if (verdict === 'checking') return lastGood;
		if (verdict === 'slow') return (lastGood = readAsText(doc.text));
		try {
			return (lastGood = readText(doc.text, doc.name, {
				missing: doc.missing
			}));
		} catch (e) {
			// A file too complex for its parser shows as its text, saying why in the reader's words.
			const complexity = complexityOf(e);
			if (complexity) return (lastGood = readAsText(doc.text, complexity));
			return { ...lastGood, error: messageOf(e) };
		}
	});
	// The document is never mutated, and deep proxies made walking 100k rows ~100x slower: none here.
	const value = $derived(read.value);
	const comments = $derived(read.comments);
	const textFormat = $derived(read.textFormat);
	const source = $derived(read.source);
	const text = $derived(read.text);
	const error = $derived(read.error);
	const duplicates = $derived(read.duplicates);
	const csvProblems = $derived(read.csvProblems);
	/** Shows the value at `path`, found in the text as `format` lays it out, in the host's editor; unset where the host has none to show. */
	const revealer = (format: TextFormat) =>
		host.showInSource
			? (path: Path) =>
					host.showInSource?.(locate(doc.text, path, format), path)
			: undefined;
	const revealPath = $derived(revealer(textFormat));
	// A CSV warning names a row of the CSV, also when the file is shown as its text.
	const revealRow = $derived(revealer('csv'));
	$effect(() => {
		const [v, src] = [value, source];
		untrack(() => onread?.(v, src));
	});

	const settings = $derived(
		comments
			? { ...doc, schemaOptions: withComments(comments, doc.schemaOptions) }
			: doc
	);

	/** Holds the latest of the two ways to reveal: a path, or a place in the text. */
	let shown = $state<Reveal>();
	$effect(() => {
		if (reveal) shown = reveal;
	});
	/** Holds the path last revealed from a place in the text. */
	let cursorPath: string | undefined;
	$effect(() => {
		if (!revealAt) return;
		const path = pathAt(doc.text, revealAt.offset, textFormat);
		const key = JSON.stringify(path);
		if (key === cursorPath) return;
		cursorPath = key;
		shown = { path, seq: (untrack(() => shown)?.seq ?? 0) + 1 };
	});

	/** Holds what the reader changed in the tables, for a document whose host can save it. */
	let viewEdits = $state.raw<AuiEdit[]>([]);
	/** Counts Discards: each makes the rendering anew, as the options describe it. */
	let run = $state(0);
	// Saves at once if the reader chose so; a short wait gathers a drag or several clicks.
	debounced(
		() =>
			doc.savesView && doc.saveView && viewEdits.length ? viewEdits : undefined,
		300,
		(edits) => edits && doc.saveView?.(edits)
	);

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
		onreveal={revealPath}
	/>
{:else if csvProblems}
	<CsvWarnings
		problems={csvProblems}
		locale={doc.format.locale}
		onreveal={revealRow}
	/>
{:else if read.markdownAsText}
	<MarkdownAsText />
{:else if read.tooComplex}
	<TooComplex complexity={read.tooComplex} />
{/if}
{#if doc.saveView && viewEdits.length && !doc.savesView}
	<SaveViewBar
		file={doc.auiName ?? (doc.name ? sidecarNames(doc.name).aui : undefined)}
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
			{text}
			{scheme}
			localFile={host.localFile}
			webMedia={doc.webMedia}
			maximizable={!host.fillsWindow}
			searchOpener={!host.opensSearch}
			{ownSearch}
			{openSearch}
			onviewedits={doc.saveView
				? // A plain copy: the views' edits may hold reactive state, which a host can't post to itself.
					(e) => (viewEdits = $state.snapshot(e))
				: undefined}
			openLink={host.openLink}
			{atHeading}
			ongo={revealPath}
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
		/* Shows the last good rendering, while the text doesn't parse. */
		.stale {
			opacity: 0.5;
		}
	}
</style>
