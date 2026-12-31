<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '../tooltip.svelte.ts';
	import type { PanZoom } from './pan-zoom.svelte';
	import IconFit from '~icons/lucide/shrink';
	import IconMinus from '~icons/lucide/minus';
	import IconPlus from '~icons/lucide/plus';

	/**
	 * Shows the buttons over a pane's drawing: zoom out, zoom in, fit. `before` and `after` add the
	 * pane's own; a button there with the class `zoom-button` looks like these.
	 */
	let {
		view,
		before,
		after
	}: {
		view: PanZoom;
		before?: Snippet;
		after?: Snippet;
	} = $props();
</script>

<div class="zoom">
	{@render before?.()}
	<button
		class="zoom-button"
		aria-label={t('structure.zoomOut')}
		onclick={() => view.center(1 / 1.25)}
	>
		<IconMinus
			class="icon"
			aria-hidden="true"
		/>
	</button>
	<button
		class="zoom-button"
		aria-label={t('structure.zoomIn')}
		onclick={() => view.center(1.25)}
	>
		<IconPlus
			class="icon"
			aria-hidden="true"
		/>
	</button>
	<button
		class="zoom-button"
		aria-label={t('structure.fit')}
		{@attach tooltip(() => t('structure.fit'))}
		onclick={view.fit}
	>
		<IconFit
			class="icon"
			aria-hidden="true"
		/>
	</button>
	{@render after?.()}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.zoom {
			position: absolute;
			right: 0.5rem;
			bottom: 0.5rem;
			display: flex;
			gap: 0.25rem;
		}
		/* The buttons over the drawing, the pane's own among them, in one frame: at no weight of their
		   own, so a pane's rule for one of its buttons (pressed) wins over their hover. */
		:where(.zoom) :global(.zoom-button) {
			padding: 0.375rem;
			border: var(--control-border-width, 1px) solid
				var(--control-border-color, var(--color-line));
			border-radius: var(--radius-md);
			box-shadow: var(--control-shadow, none);
			background-color: var(--color-surface);
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
			/* A switch that is on. After the hover, so hovering keeps it lit. */
			&:global([aria-pressed='true']) {
				border-color: var(--control-on-border);
				background-color: var(--control-on-background);
				color: var(--control-on-color);
				box-shadow: none;
			}
		}
		:where(.zoom) :global(.zoom-button .icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
	}
</style>
