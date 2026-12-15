<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import DocumentViews from './document/DocumentViews.svelte';
	import PrintedName from './render/PrintedName.svelte';
	import BrandLine from './render/BrandLine.svelte';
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
		scheme,
		fills = false,
		...views
	}: Omit<ComponentProps<typeof DocumentViews>, 'class'> & {
		/** Holds the file's name, printed under the document with the date. */
		printedName?: string;
		/** Tells that the viewer is all the host's window shows: a lone table then runs edge to edge. */
		fills?: boolean;
		/** Points to the element carrying the color scheme and fonts (`data-color-scheme`); unset, the page's html. */
		scheme?: HTMLElement;
	} = $props();
	const settings = $derived(views.settings);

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
<DocumentViews
	{...views}
	class="viewer-root {printedName ? 'printed' : ''} {fills ? 'fills' : ''}"
/>
<BrandLine
	brand={settings.brand}
	licensee={settings.licensee}
/>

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
