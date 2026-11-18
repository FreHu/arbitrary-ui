<script lang="ts">
	import { untrack } from 'svelte';
	import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
	import ViewPicker from '@arbitrary-ui/viewer/render/ViewPicker.svelte';
	import {
		VIEW_KEY,
		type DocumentView
	} from '@arbitrary-ui/viewer/render/views';
	import type { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import type { Kept } from './kept';

	/**
	 * The preview's own line above the document: how it shows it, and the reader's display
	 * settings. What the reader picks goes to the viewer (`onchange`) and is kept for the next
	 * preview.
	 */
	let {
		view = $bindable(),
		settings,
		kept,
		onchange
	}: {
		/** The view it opens in, then the one picked. */
		view: DocumentView;
		/** Kept in `kept`, as the view is. */
		settings: DisplaySettings;
		kept: Kept;
		onchange: (changes: Partial<ViewerDoc>) => void;
	} = $props();

	// Once, as the toolbar mounts: the settings are the same object for its whole life.
	untrack(() => settings).keep();
	$effect(() => kept.save(VIEW_KEY, view));
	$effect(() =>
		onchange({
			view,
			// Numbers, dates and times as VS Code writes them until the reader picks.
			format: {
				...settings.format,
				locale: settings.format.locale ?? navigator.language,
				timeZone:
					settings.format.timeZone
					?? Intl.DateTimeFormat().resolvedOptions().timeZone
			},
			paging: settings.paging,
			fonts: settings.fonts
		})
	);
</script>

<div class="toolbar">
	<ViewPicker
		bind:view
		class="tool-button compact"
	/>
	<!-- VS Code has the rest: its colour theme and display language, arbitraryUi.theme and
	     arbitraryUi.loadWebMedia, arbitraryUi.saveViewAutomatically. -->
	<DisplaySettingsMenu
		{settings}
		omit={['theme', 'look', 'language', 'webMedia']}
		class="tool-button compact"
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.toolbar {
			display: flex;
			height: var(--toolbar-height);
			align-items: flex-end;
			justify-content: flex-end;
			gap: 0.375rem;
			padding-inline: 0.625rem;
		}
		@media (width >= 48rem) {
			.toolbar {
				padding-inline: 1rem;
			}
		}
	}
</style>
