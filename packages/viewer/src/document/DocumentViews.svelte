<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from '../render/lazy';
	const DocumentStructure = lazy(
		() => import('../render/diagram/DocumentStructure.svelte')
	);
	const Outline = lazy(() => import('../render/diagram/Outline.svelte'));
</script>

<script lang="ts">
	import type { NotEditable } from '../render/edit-mode.svelte';
	import type {
		DocumentText,
		EditableParts,
		ValueEditing,
		LocalFile,
		FilesBeside,
		Reveal,
		WebMedia
	} from '../render/context';
	import type { OpenLink } from '../render/links';
	import type { DocSource } from '../render/doc-source';
	import Preview from '../render/Preview.svelte';
	import type { TablePart } from '@arbitrary-ui/core/infer/table-parts';
	import type { DocumentView } from '../render/views';
	import type { ViewerHost, ViewerSettings } from '../types';
	import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
	import { withMaskChoices, type ViewChoices } from './view-choices.svelte';
	import type { Searchable } from '../render/find/document-find.svelte';
	import { holdsMasked, masked } from '@arbitrary-ui/core/infer/as-shown';
	import type { CellChoices } from './cell-choices';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import type { WebImageAnswers } from '../render/web-images.svelte';
	import { showOnly } from './show-only';

	/**
	 * Shows a document as the view picked shows it: the preview, or the outline or structure as the
	 * web app's panes show them, for a host without panes (ViewPicker). Each host that offers the
	 * pick shows the same three.
	 */
	let {
		value,
		path,
		settings,
		reveal,
		markPaths = false,
		log = false,
		tables,
		localFile,
		filesBeside,
		webMedia,
		imageAnswers,
		source,
		text,
		edit,
		canEdit,
		notEditable,
		duplicates,
		keyNotes,
		spellings,
		maximizable = true,
		searchOpener = true,
		openSearch,
		onviewedits,
		choices,
		cells,
		maskWarning,
		onmasknotes,
		openLink,
		atHeading,
		ongo,
		view = 'preview',
		class: cls = ''
	}: {
		/**
		 * Picks the preview, or the document as the web app's outline or structure pane shows it: those
		 * read neither options nor theme, and `reveal` and `markPaths` reach only the outline.
		 */
		view?: DocumentView;
		/** Opens a file a link names (see ViewerHost.openLink). */
		openLink?: OpenLink;
		/** Goes to a markdown heading picked in the outline, by its path (see MarkdownOutline). */
		ongo?: (path: Path) => void;
		/** Brings into view the heading a link named in the file it opened (see Preview). */
		atHeading?: { fragment: string };
		/** A button fills the window with the document (see Preview). */
		maximizable?: boolean;
		/** Shows the search's own button (see Preview). */
		searchOpener?: boolean;
		/** Each new one opens the search (see Preview). */
		openSearch?: { seq: number };
		value: unknown;
		/** Says where `value` sits in the document it was selected from (see Preview). */
		path?: Path;
		settings: ViewerSettings;
		/** Lists where a CSV's tables are (see Preview). */
		tables?: readonly TablePart[];
		/** The document was read as a log (see Preview). */
		log?: boolean;
		/** Names a path to bring into view and flash, e.g. the editor's cursor; needs `markPaths`. */
		reveal?: Reveal;
		/** Values carry their path, for a host with the text: Alt+click and `reveal` use them. */
		markPaths?: boolean;
		/** Reads files beside the document (see ViewerHost.localFile). */
		localFile?: LocalFile;
		/** Lists files beside the document (see ViewerHost.filesBeside). */
		filesBeside?: FilesBeside;
		/** Holds the reader's choice to load media from the web, which the host keeps; unset, each asks. */
		webMedia?: WebMedia;
		/** Holds the reader's answers on this document's images from the web (see Preview). */
		imageAnswers?: WebImageAnswers;
		/** Holds text that parses to `value` (see DocSource): the schema check copies that, not the value. */
		source?: DocSource;
		/** Holds the text `value` was read from (see Preview): what a value shown as code shows. */
		text?: DocumentText;
		/** Edits a value in place while Edit is on (see Preview). */
		edit?: ValueEditing;
		/** Tells what of the document could be changed, Edit on or off (see Preview). */
		canEdit?: EditableParts;
		/** Says why nothing of it can be changed while Edit is on (see Preview). */
		notEditable?: NotEditable;
		/** Lists the keys written more than once in an object of the text (see Preview). */
		duplicates?: DuplicateKey[];
		/** Holds notes on keys, shown as a repeated key's are (see Preview). */
		keyNotes?: { path: Path; text: string }[];
		/** Reads a number as written in the text, for the outline (see Outline). */
		spellings?: (path: Path, limit: number) => Map<string, string> | undefined;
		/** Receives what the reader changed in the view against the options, each time it changes (see Preview). */
		onviewedits?: (edits: AuiEdit[]) => void;
		/** Holds what the reader chose in the view of this document (see Preview). */
		choices?: ViewChoices;
		/** Holds what the reader can choose of how the text's cells are read (see Preview). */
		cells?: CellChoices;
		/** Hears of the masks that hide nothing (see ViewerHost.maskWarning). */
		maskWarning?: ViewerHost['maskWarning'];
		/** Takes the notes on masks that hide nothing, for an export to say them too (see Preview). */
		onmasknotes?: (notes: readonly string[]) => void;
		/** Classes the preview's root, and the box the outline and structure fill. */
		class?: string;
	} = $props();

	/** Holds what the outline's or the structure's own find searches: as the preview shows it, masks applied. */
	const searchable = $derived.by((): Searchable | undefined => {
		if (view === 'preview') return undefined;
		const { auiOptions, schemaOptions } = settings;
		const options = withMaskChoices(auiOptions, schemaOptions, choices);
		return {
			value: masked(value, options, path),
			masks: () => holdsMasked(value, options, path)
		};
	});

	/**
	 * Shows only a part of the document picked in the outline or the structure, which the preview then
	 * shows; not in markdown, which select doesn't reach, nor where no choices are kept.
	 */
	const onshowonly = $derived.by(() => {
		const c = choices;
		if (!c || value instanceof MarkdownDoc) return undefined;
		return (at: Path) => showOnly(c, [...(path ?? []), ...at]);
	});
</script>

<!-- The outline and the structure fill a height and scroll inside it: the outline under its find
     box, the structure on a surface that pans. -->
{#if view === 'outline'}
	<div class="au-root pane-root {cls}">
		<Outline
			{value}
			{searchable}
			{reveal}
			{markPaths}
			{spellings}
			{ongo}
			{onshowonly}
			locale={settings.format.locale}
		/>
	</div>
{:else if view === 'structure'}
	<div class="au-root pane-root {cls}">
		<DocumentStructure
			{value}
			{searchable}
			locale={settings.format.locale}
			schema={settings.schema}
			schemaFiles={settings.schemaFiles}
			{onshowonly}
		/>
	</div>
{:else}<Preview
		{value}
		{path}
		auiOptions={settings.auiOptions}
		rulesFrom={settings.rulesFrom}
		ownKeys={settings.ownKeys}
		schemaOptions={settings.schemaOptions}
		schema={settings.schema}
		schemaFiles={settings.schemaFiles}
		{source}
		{text}
		{edit}
		{canEdit}
		{notEditable}
		{duplicates}
		{keyNotes}
		format={settings.format}
		paging={settings.paging}
		theme={settings.theme}
		css={settings.css}
		hostCss={settings.hostCss}
		{reveal}
		{markPaths}
		{log}
		{tables}
		{localFile}
		{filesBeside}
		{webMedia}
		{imageAnswers}
		{maximizable}
		{searchOpener}
		{openSearch}
		{onviewedits}
		{choices}
		{cells}
		{maskWarning}
		{onmasknotes}
		{openLink}
		{atHeading}
		class={cls}
	/>{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* A host with something of its own above the document leaves it the rest of the window's
		   height through --au-viewer-height. */
		.pane-root {
			display: flex;
			height: var(--au-viewer-height, 100vh);
			flex-direction: column;
		}
	}
</style>
