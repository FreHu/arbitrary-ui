<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from './render/lazy';
	const DocumentStructure = lazy(
		() => import('./render/diagram/DocumentStructure.svelte')
	);
	const Outline = lazy(() => import('./render/diagram/Outline.svelte'));
</script>

<script lang="ts">
	import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import type {
		DocumentText,
		LocalFile,
		Reveal,
		WebMedia
	} from './render/context';
	import type { OpenLink } from './render/links';
	import type { DocSource } from './render/doc-source';
	import Preview from './render/Preview.svelte';
	import type { DocumentView } from './render/views';
	import PrintedName from './render/PrintedName.svelte';
	import BrandLine from './render/BrandLine.svelte';
	import { followColorScheme, useFonts, useTextSize } from './colorScheme';
	import type { ViewerSettings } from './types';
	import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';

	/**
	 * Shows a document already read, as the app shows it. Without the text there is nothing to
	 * parse or point back into, so no parser comes along: what an exported page carries.
	 */
	let {
		value,
		path,
		settings,
		reveal,
		markPaths = false,
		log = false,
		localFile,
		webMedia,
		source,
		text,
		duplicates,
		printedName,
		scheme,
		maximizable = true,
		searchOpener = true,
		ownSearch = true,
		openSearch,
		onviewedits,
		openLink,
		atHeading,
		ongo,
		view = 'preview'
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
		/** Shows the document's own search; off where the host searches it from a box of its own (see Preview). */
		ownSearch?: boolean;
		/** Each new one opens the search (see Preview). */
		openSearch?: { seq: number };
		value: unknown;
		/** Says where `value` sits in the document it was selected from (see Preview). */
		path?: Path;
		settings: ViewerSettings;
		/** The document was read as a log (see Preview). */
		log?: boolean;
		/** Names a path to bring into view and flash, e.g. the editor's cursor; needs `markPaths`. */
		reveal?: Reveal;
		/** Values carry their path, for a host with the text: Alt+click and `reveal` use them. */
		markPaths?: boolean;
		/** Reads files beside the document (see ViewerHost.localFile). */
		localFile?: LocalFile;
		/** Holds the reader's choice to load media from the web, which the host keeps; unset, each asks. */
		webMedia?: WebMedia;
		/** Holds text that parses to `value` (see DocSource): the schema check copies that, not the value. */
		source?: DocSource;
		/** Holds the text `value` was read from (see Preview): what a value shown as code shows. */
		text?: DocumentText;
		/** Lists the keys the text writes more than once in an object (see Preview). */
		duplicates?: DuplicateKey[];
		/** Holds the file's name, printed under the document with the date. */
		printedName?: string;
		/** Points to the element carrying the color scheme and fonts (`data-color-scheme`); unset, the page's html. */
		scheme?: HTMLElement;
		/** Receives what the reader changed in the view against the options, each time it changes (see Preview). */
		onviewedits?: (edits: AuiEdit[]) => void;
	} = $props();

	$effect.pre(() => useLanguage(settings.language, settings.catalogs));
	$effect(() => followColorScheme(settings.colorScheme, scheme));
	$effect(() => useFonts(settings.fonts, scheme));
	$effect(() => useTextSize(settings.textSize, scheme));
</script>

<!-- The outline and the structure fill a height and scroll inside it: the outline under its find
     box, the structure on a surface that pans. -->
{#if printedName}
	<div class="printed-name">
		<PrintedName
			name={printedName}
			brand={settings.brand}
		/>
	</div>
{/if}
{#if view === 'outline'}
	<div class="au-root viewer-root pane-root">
		<Outline
			{value}
			{reveal}
			{markPaths}
			{ongo}
			locale={settings.format.locale}
		/>
	</div>
{:else if view === 'structure'}
	<div class="au-root viewer-root pane-root">
		<DocumentStructure
			{value}
			locale={settings.format.locale}
			schema={settings.schema}
			schemaFiles={settings.schemaFiles}
		/>
	</div>
{:else}<Preview
		{value}
		{path}
		auiOptions={settings.auiOptions}
		rulesFrom={settings.rulesFrom}
		schemaOptions={settings.schemaOptions}
		schema={settings.schema}
		schemaFiles={settings.schemaFiles}
		{source}
		{text}
		{duplicates}
		format={settings.format}
		paging={settings.paging}
		theme={settings.theme}
		css={settings.css}
		{reveal}
		{markPaths}
		{log}
		{localFile}
		{webMedia}
		{maximizable}
		{searchOpener}
		{ownSearch}
		{openSearch}
		{onviewedits}
		{openLink}
		{atHeading}
		class="viewer-root {printedName ? 'printed' : ''}"
	/>{/if}
<BrandLine
	brand={settings.brand}
	licensee={settings.licensee}
/>

<style>
	@layer reset, base, components;
	@layer components {
		/* Preview's root, which this component has no element of its own around. A host with
		   something of its own above the viewer leaves it the rest of the window's height through
		   --au-viewer-height. */
		:global(.au-root.viewer-root) {
			min-height: var(--au-viewer-height, 100vh);
			padding: 1rem 0.625rem;
		}
		.pane-root {
			display: flex;
			height: var(--au-viewer-height, 100vh);
			flex-direction: column;
		}
		@media print {
			:global(.au-root.viewer-root.printed) {
				min-height: 0;
			}
		}
		/* Sits above the document, where the viewer's padding would put its first line. */
		.printed-name {
			padding: 1rem 0.625rem 0;
		}
		@media (width >= 48rem) {
			:global(.au-root.viewer-root),
			.printed-name {
				padding-inline: 1rem;
			}
		}
	}
</style>
