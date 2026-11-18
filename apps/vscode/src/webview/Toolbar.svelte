<script lang="ts">
	import ViewPicker from '@arbitrary-ui/viewer/render/ViewPicker.svelte';
	import {
		VIEW_KEY,
		type DocumentView
	} from '@arbitrary-ui/viewer/render/views';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import type { Kept } from './kept';

	/**
	 * The preview's own line above the document: how it shows it. What the reader picks goes to
	 * the viewer (`onchange`) and is kept for the next preview.
	 */
	let {
		view = $bindable(),
		kept,
		onchange
	}: {
		/** The view it opens in, then the one picked. */
		view: DocumentView;
		kept: Kept;
		onchange: (changes: Partial<ViewerDoc>) => void;
	} = $props();

	$effect(() => kept.save(VIEW_KEY, view));
	$effect(() => onchange({ view }));
</script>

<div class="toolbar">
	<ViewPicker
		bind:view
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
