<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import DocumentViews from './document/DocumentViews.svelte';
	import PrintedName from './render/PrintedName.svelte';
	import BrandLine from './render/BrandLine.svelte';
	import PartBar from './render/PartBar.svelte';
	import TokenNote from './render/TokenNote.svelte';
	import FileWarnings from './render/FileWarnings.svelte';
	import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
	import type { Token } from '@arbitrary-ui/core/infer/formats/token';
	import type { DocumentPart } from '@arbitrary-ui/core/plugins';
	import FormulasAsOf from './render/FormulasAsOf.svelte';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import {
		followColorScheme,
		useFonts,
		usePageWidth,
		useTextSize
	} from './colorScheme';

	/**
	 * Shows a document already read, as the app shows it, on a page of its own: its language, colors,
	 * fonts and brand line, around the view picked (DocumentViews, which takes the rest of the props).
	 * Without the text there is nothing to parse or point back into, so no parser comes along: what an
	 * exported page carries.
	 */
	let {
		printedName,
		part,
		warnings = [],
		token,
		scheme,
		fills = false,
		...views
	}: Omit<ComponentProps<typeof DocumentViews>, 'class'> & {
		/** Holds the file's name, printed under the document with the date. */
		printedName?: string;
		/** Says the value holds only the first items of its file, which shows above it. */
		part?: DocumentPart;
		/** Lists what is wrong with the files the value came from, shown above it. */
		warnings?: readonly FileWarning[];
		/** Says what the token the value came from is worth, shown above it. */
		token?: Token;
		/** Tells that the viewer is all the host's window shows: a lone table then runs edge to edge. */
		fills?: boolean;
		/** Points to the element carrying the color scheme and fonts (`data-color-scheme`); unset, the page's html. */
		scheme?: HTMLElement;
	} = $props();
	/** Holds how far a formula shown reads the clock: its day, or its time too. Unset, none does. */
	let clockRead = $state<'day' | 'moment'>();
	/** Notes that one does, once what compiles it is done: a formula is compiled while the page works itself out. */
	const onclock = (moment: boolean) =>
		queueMicrotask(() => {
			if (moment) clockRead = 'moment';
			else clockRead ??= 'day';
		});
	/** Holds the settings; under a fixed clock, formulas tell when they read it. */
	const settings = $derived.by(() => {
		const { format } = views.settings;
		if (!format.clock) return views.settings;
		const told: FormatOptions = { ...format, onclock };
		return { ...views.settings, format: told };
	});

	$effect.pre(() => useLanguage(settings.language, settings.catalogs));
	$effect(() => followColorScheme(settings.colorScheme, scheme));
	$effect(() => useFonts(settings.fonts, scheme));
	$effect(() => useTextSize(settings.textSize, scheme));
	$effect(() => usePageWidth(settings.pageWidth, scheme));
</script>

{#if printedName}
	<div class="printed-name">
		<PrintedName
			name={printedName}
			brand={settings.brand}
		/>
	</div>
{/if}
{#if part}
	<PartBar
		{part}
		counted
	/>
{/if}
<FileWarnings {warnings} />
{#if token}
	<TokenNote
		{token}
		format={settings.format}
	/>
{/if}
<DocumentViews
	{...views}
	{settings}
	class="viewer-root {printedName ? 'printed' : ''} {fills ? 'fills' : ''}"
/>
<div class="foot">
	<BrandLine
		brand={settings.brand}
		licensee={settings.licensee}
	/>
	{#if settings.format.clock && clockRead}
		<FormulasAsOf
			clock={settings.format.clock}
			moment={clockRead === 'moment'}
			locale={settings.format.locale}
			timeZone={settings.format.timeZone}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Preview's root, or the box the outline and structure fill, which this component has no
		   element of its own around. A host with something of its own above the viewer leaves it the
		   rest of the window's height through --au-viewer-height. */
		:global(.au-root.viewer-root) {
			min-height: var(--au-viewer-height, 100vh);
			padding: 1rem 0.625rem;
		}
		/* The whole page over the window keeps the room it had: it has its own padding, and the overlay's
		   on top would take width and rows off a table. */
		:global(.au-maximized:has(> .au-root.viewer-root)) {
			padding: 0;
		}
		@media print {
			:global(.au-root.viewer-root.printed) {
				min-height: 0;
			}
		}
		.foot {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			justify-content: space-between;
			/* The brand line and the formulas' day: small, and quiet. */
			> :global(*) {
				padding: 0.5rem 0.625rem 0.75rem;
				font-size: var(--text-xs);
				line-height: var(--text-xs--line-height);
				color: var(--color-muted);
				@media (width >= 48rem) {
					padding-inline: 1rem;
				}
				@media print {
					padding-inline: 0;
				}
			}
		}
		/* Sits above the document, where the viewer's padding would put its first line. On paper only: on
		   screen its padding would push the document down. */
		.printed-name {
			padding: 1rem 0.625rem 0;
			@media screen {
				display: none;
			}
		}
		@media (width >= 48rem) {
			:global(.au-root.viewer-root),
			.printed-name {
				padding-inline: 1rem;
			}
		}
	}
</style>
