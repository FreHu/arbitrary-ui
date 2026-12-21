<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import type { Component } from 'svelte';

	/** Draws the round play button of clips and note rolls; the icon (play, pause, stop) says what a click does. */
	let {
		icon: Icon,
		label,
		title,
		onclick
	}: {
		icon: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		label: string;
		title: string;
		onclick: () => void;
	} = $props();
</script>

<button
	class="play"
	aria-label={label}
	{@attach tooltip(() => title)}
	{onclick}
>
	<!-- Fills the icon: solid shapes read better than outlines on the small round button. -->
	<Icon
		class="icon"
		aria-hidden="true"
	/>
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.play {
			display: grid;
			flex-shrink: 0;
			place-items: center;
			width: 1.75rem;
			height: 1.75rem;
			border-radius: 9999px;
			background-color: var(--color-accent-solid);
			color: var(--color-on-accent);
			@media (hover: hover) {
				&:hover {
					filter: brightness(110%);
				}
			}
		}
		.play :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.play :global(.icon *) {
			fill: currentColor;
		}
	}
</style>
