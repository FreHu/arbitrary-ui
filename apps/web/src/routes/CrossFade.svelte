<script lang="ts">
	// Shows a live viewer's page and the file it was made from one over the other, cross-fading between
	// them: the one not shown fades back, blurred. Both stay mounted, so what the reader opened on the
	// page is still open when they come back to it.
	import type { Snippet } from 'svelte';

	let {
		showText,
		page,
		file
	}: {
		/** Tells whether the file shows rather than the page. */
		showText: boolean;
		page: Snippet;
		file: Snippet;
	} = $props();
</script>

<div class="stage">
	<div
		class="layer page"
		class:off={showText}
		inert={showText}
	>
		{@render page()}
	</div>
	<div
		class="layer"
		class:off={!showText}
		inert={!showText}
	>
		{@render file()}
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.stage {
			position: relative;
			height: 100%;
		}
		.layer {
			position: absolute;
			inset: 0;
			overflow: auto;
			transition-property: opacity, scale, filter;
			transition-duration: 300ms;
			transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
			&.off {
				pointer-events: none;
				opacity: 0;
				scale: 0.98;
				filter: blur(8px);
			}
			@media (prefers-reduced-motion: reduce) {
				transition: none;
			}
		}
		/* The viewer fills the window as a page of its own; here its brand line follows the document. */
		.page :global(.au-root) {
			min-height: 0;
		}
	}
</style>
