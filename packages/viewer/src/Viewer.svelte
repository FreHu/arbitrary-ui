<script lang="ts">
	import { WebImageAnswers } from './render/web-images.svelte';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { isLog, locate, pathAt } from '@arbitrary-ui/core/infer/locate';
	import { cellReading, type Path } from '@arbitrary-ui/core/infer/aui';
	import {
		ownSchema,
		schemaOptionsOf
	} from '@arbitrary-ui/core/infer/schema/schema';
	import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
	import { untrack } from 'svelte';
	import type { Reveal } from './render/context';
	import { withClefColumns } from '@arbitrary-ui/core/infer/formats/clef';
	import { withComments } from '@arbitrary-ui/core/input/sidecar-options';
	import type { ViewerDoc, ViewerHost } from './types';
	import ValueViewer from './ValueViewer.svelte';
	import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
	import { DocumentReader, spellingsOf } from './document/read';
	import { ViewEdits, type SaveView } from './document/view-edits.svelte';
	import { documentToExport, schemaLeftOf } from './document/to-export';
	import { cellChoices, readingOptions } from './document/cell-choices';
	import { fileLocaleOf } from './document/file-locale';
	import { fillViewStatus } from './document/view-status.svelte';
	import { ValueEdits } from './document/value-edits.svelte';
	import DocumentBars from './document/DocumentBars.svelte';
	import SidecarProblems from './document/SidecarProblems.svelte';
	import DocumentBody from './document/DocumentBody.svelte';
	import KeysDialog from './render/KeysDialog.svelte';
	import { placeOf, viewerKeys } from './render/key-list';
	import { activeElement } from './render/active-element';
	import { notEditableIn } from './render/edit-mode.svelte.ts';
	import { isSaveKey, typedUnwritten, writeTyped } from './render/open-fields';
	import { inBackground } from './render/in-background';
	import { providePicks } from './render/picks.svelte';
	import { typingIn } from './render/typing';

	/**
	 * Renders a document for any host: reads the text through the document layer every host shares,
	 * shows it as the app does, and says where an Alt+clicked value sits in the text. Text that
	 * doesn't parse (mid-edit) leaves the last good rendering up, with the error above it, until
	 * another document opens.
	 */
	let {
		doc,
		host = {},
		reveal,
		revealAt,
		atHeading,
		printedName,
		scheme
	}: {
		/** Holds the file's name, printed above the document (ValueViewer). */
		printedName?: string;
		/** Brings into view the heading a link named in this file, once it shows. */
		atHeading?: { fragment: string };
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

	const kept = untrack(() => host.viewStatus?.picks);
	if (kept) providePicks(kept);

	/**
	 * Holds what the reader did in the document: their choices in the view and the changes to take back.
	 * They end with its name. New data under the same name (`doc.document`) is the same document, so a
	 * page that refreshes live data keeps the reader's sort, hidden columns and masks.
	 */
	const docName = $derived(doc.name);
	const edits = $derived.by(() => {
		void docName;
		return new ViewEdits();
	});
	/** Writes what is typed in an open field and closes it, for the host's Edit button to go off; resolves to whether it was taken. */
	export const finishEdit = () => valueEdits.finish();
	const valueEdits = $derived.by(() => {
		void docName;
		return new ValueEdits(() => ({
			on: !!doc.editing,
			// What the page shows, which its paths are of: a long markdown text is checked before it shows.
			text: read.readFrom ?? doc.text,
			latest: doc.text,
			format: textFormat,
			value,
			name: doc.name,
			reading: read.reading,
			write: doc.writeText,
			asTyped: doc.asTyped,
			renamed: doc.renamed
		}));
	});
	/** Holds the reader's answers on images from the web: the exception, as new data may name other images. It asks again. */
	const dataName = $derived(doc.document ?? doc.name);
	const imageAnswers = $derived.by(() => {
		void dataName;
		return new WebImageAnswers();
	});

	// Not state: `read` alone asks it, and it keeps what it showed between reads.
	const ownReader = new DocumentReader();
	const reader = $derived(doc.reader ?? ownReader);
	// Derives it rather than writing state from an effect: an effect writing what the whole document reads
	// makes Svelte walk every reader of it on each new text. The same text read again gives the same
	// document, so nothing draws again when only a setting changed.
	const base = $derived({
		auiOptions: doc.auiOptions,
		schemaOptions: doc.schemaOptions
	});
	const reading = $derived(cellReading(readingOptions(base, edits.choices)));
	const read = $derived(
		reader.read({
			text: doc.text,
			name: doc.name,
			document: doc.document,
			fromBytes:
				doc.value === undefined
					? undefined
					: { text: doc.text, value: doc.value },
			options: {
				missing: doc.missing,
				...reading
			}
		})
	);
	const cells = $derived(cellChoices(read, base, edits.choices));
	// The document is never mutated, and deep proxies made walking 100k rows ~100x slower: none here.
	const value = $derived(read.value);
	const textFormat = $derived(read.format);
	const spellings = $derived(spellingsOf(read));
	/** Says why values can't be changed in place, as far as the viewer knows; undefined where they can. */
	const notEditable = $derived(
		notEditableIn({
			writes: !!doc.writeText,
			hasValue: read.hasValue,
			value,
			format: textFormat,
			fromBytes: !!read.fromBytes,
			savesOver: doc.savesOver
		})
	);
	const editable = $derived(!notEditable);
	$effect(() => host.canEdit?.(editable, notEditable));
	/** Shows the value at `path`, found in the text as `format` lays it out, in the host's editor; unset where the host has none to show. */
	const revealer = (format: TextFormat) =>
		host.showInSource
			? (path: Path) =>
					host.showInSource?.(
						locate(doc.text, path, format, read.reading),
						path
					)
			: undefined;
	const revealPath = $derived(revealer(textFormat));
	// A warning names a row of the CSV or the log, also when the file is shown as its text.
	const revealRow = $derived(revealer(read.log ? 'log' : 'csv'));

	/** Tells what isn't applied of the schema the text goes by. */
	const schemaLeft = $derived(schemaLeftOf(doc));
	const schema = $derived(ownSchema(doc.schema, read.schema));
	// The host works out the options without the text's comments and its format's schema (documentOptions);
	// only this read has them.
	const settings = $derived({
		...doc,
		schema,
		auiOptions: withClefColumns(doc.auiOptions, {
			...doc.fileOptions,
			...read.comments
		}),
		schemaOptions: withComments(
			read.comments,
			schema === doc.schema
				? doc.schemaOptions
				: { ...doc.schemaOptions, ...schemaOptionsOf(schema) },
			doc.fileOptions
		)
	});

	/** Holds the latest of the two ways to reveal: a path, or a place in the text. */
	let shown = $state<Reveal>();
	$effect(() => {
		if (reveal) shown = reveal;
	});
	/** Shows the preview at a part of a markdown file picked in its structure. */
	function jump(path: Path) {
		host.viewStatus?.showPreview?.();
		shown = { path, seq: (shown?.seq ?? 0) + 1 };
	}
	/** Holds the path last revealed from a place in the text. */
	let cursorPath: string | undefined;
	$effect(() => {
		if (!revealAt) return;
		const path = pathAt(doc.text, revealAt.offset, textFormat, read.reading);
		const key = stringify(path);
		if (key === cursorPath) return;
		cursorPath = key;
		shown = { path, seq: (untrack(() => shown)?.seq ?? 0) + 1 };
	});

	/** Holds the search of the host's toolbar, for whichever view shows. */
	const find = $derived(host.viewStatus?.find);
	// Words left in it from the document before would move this one to its first match, with no search to be seen.
	$effect(() => {
		void dataName;
		untrack(() => {
			if (find && !host.viewStatus?.searching) find.query = '';
		});
	});
	/** Holds the step last followed: one made before this viewer was is of another document. */
	let followed = untrack(() => find?.current?.seq);
	$effect(() => {
		const c = find?.current;
		if (!c || c.seq === followed) return;
		followed = c.seq;
		const { path, occurrence } = c;
		untrack(() => (shown = { path, occurrence, seq: (shown?.seq ?? 0) + 1 }));
	});

	const saveView = $derived<SaveView | undefined>(
		doc.saveView && {
			save: (edits, how) => doc.saveView?.(edits, how?.always, how?.atOnce),
			file: doc.auiName ?? (doc.name ? sidecarNames(doc.name).aui : undefined),
			atOnce: doc.savesView,
			invalid: doc.auiInvalid
		}
	);

	// The host's View button shows what the strips above the document would.
	$effect(() => {
		if (host.viewStatus)
			fillViewStatus(host.viewStatus, {
				saveView,
				edits,
				auiFiles: doc.auiFiles,
				openAui: doc.openAui,
				fileLocale: fileLocaleOf(read, base, edits.choices)
			});
	});

	/** Holds which masks hide nothing, as the preview says them. */
	let maskNotes = $state.raw<readonly string[]>([]);
	// Its Export button takes the document as it shows.
	$effect(() => {
		const { viewStatus } = host;
		if (!viewStatus) return;
		viewStatus.toExport = documentToExport({
			doc,
			read,
			settings,
			edits: edits.edits,
			maskNotes
		});
		return () => (viewStatus.toExport = undefined);
	});

	/** Holds the place the keyboard was in when `?` opened the list of keys; unset while it's closed. */
	let keysHere = $state<string>();
	/** Writes what is typed in an open field, and has the host save it with the rest; not where the text refused it. */
	async function saveTyped() {
		if (typedUnwritten() && !(await writeTyped({ stay: true }))) return;
		host.save?.();
	}
	/**
	 * Opens the list of keys on `?`, where the viewer is all the window shows (a VS Code panel): on
	 * someone else's page, `?` stays the page's.
	 */
	function onWindowKey(e: KeyboardEvent) {
		if (valueEdits.key(e)) return;
		if (isSaveKey(e) && (doc.editing || host.save)) {
			// Never the browser's own Save, which would save the page around the document.
			if (host.savesAtOnce || host.save) e.preventDefault();
			if (doc.editing) inBackground(saveTyped());
			return;
		}
		if (!host.fillsWindow || keysHere || e.key !== '?') return;
		if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e)) return;
		e.preventDefault();
		keysHere = placeOf(activeElement()) ?? 'table';
	}
</script>

<svelte:window onkeydown={onWindowKey} />

{#if keysHere}
	<KeysDialog
		groups={viewerKeys(!!host.showInSource, editable)}
		here={keysHere}
		onclose={() => (keysHere = undefined)}
	/>
{/if}

<DocumentBars
	{read}
	format={doc.format}
	auiOptions={settings.auiOptions}
	onrevealrow={revealRow}
	onrevealpath={revealPath}
	tokens={doc.tokens}
	{schemaLeft}
	onloadschema={doc.schemaFrom?.load}
	part={doc.part}
	leftOut={doc.leftOut}
	onreadall={doc.readWhole}
	{cells}
	{edits}
	{saveView}
	auiFiles={doc.auiFiles}
	inMenu={!!host.viewStatus}
>
	{#snippet notices()}
		<SidecarProblems problems={doc.fileProblems ?? []} />
	{/snippet}
</DocumentBars>
<DocumentBody
	{read}
	text={doc.text}
	{edits}
	onaltclick={host.showInSource
		&& ((hit) => host.showInSource?.(hit.range, hit.path))}
>
	<ValueViewer
		{value}
		name={doc.name}
		{settings}
		reveal={shown}
		markPaths
		log={isLog(textFormat)}
		tables={read.tables}
		source={read.source}
		text={read.text}
		edit={editable && doc.editing ? valueEdits : undefined}
		canEdit={editable ? valueEdits : undefined}
		notEditable={doc.editing ? notEditable : undefined}
		duplicates={read.duplicates}
		keyNotes={doc.keyNotes}
		{spellings}
		{scheme}
		localFile={host.localFile}
		linkPlaces={host.linkPlaces}
		openedAlone={host.openedAlone}
		filesBeside={host.filesBeside}
		webMedia={doc.webMedia}
		{imageAnswers}
		maximizable={!host.fillsWindow && !host.viewStatus?.holdsTools}
		onoutlined={host.viewStatus?.holdsTools
			? (on) => (host.viewStatus!.outlined = on)
			: undefined}
		fills={host.fillsWindow}
		{find}
		onsearchable={(s) => find?.setDocument(s.value, s.source, s.scope, s.masks)}
		onviewedits={doc.saveView ? edits.take : undefined}
		choices={edits.choices}
		{cells}
		openLink={host.openLink}
		maskWarning={host.maskWarning}
		onmasknotes={(notes) => (maskNotes = notes)}
		{atHeading}
		{printedName}
		ongo={revealPath}
		onjump={host.viewStatus?.showPreview && jump}
		view={doc.view}
	/>
</DocumentBody>
