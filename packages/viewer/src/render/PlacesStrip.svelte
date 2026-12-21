<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows a warning strip above the document that names places in its text: what is wrong, then the
	 * first few places, then how many more. With `onreveal`, each place is a button that shows it in the
	 * host's editor. Printed too: it says something about the data.
	 */
	let {
		kind,
		intro,
		places,
		more,
		revealTitle,
		action,
		onreveal
	}: {
		/** Names the strip for styles and specs: `au-<kind>`. */
		kind: string;
		intro: string;
		places: { path: Path; text: string }[];
		/** Says how many places go unlisted; unset when every one is listed. */
		more?: string;
		/** Says what a place's button does. */
		revealTitle: string;
		/** Adds a button that settles it, at the end. */
		action?: { label: string; onclick: () => void };
		/** Shows the place at `path` in the source, `from` the button clicked; unset where the host has none to show. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();
</script>

<div
	class="au-{kind} banner warn strip"
	role="status"
>
	<span>{intro}</span>
	{#each places as place, i (i)}
		{#if onreveal}
			<button
				class="place reveal"
				{@attach tooltip(() => revealTitle)}
				onclick={(e) => onreveal(place.path, e.currentTarget)}
			>
				{place.text}
			</button>
		{:else}
			<span class="place">{place.text}</span>
		{/if}
	{/each}
	{#if more}
		<span>{more}</span>
	{/if}
	{#if action}
		<button
			class="link"
			onclick={action.onclick}
		>
			{action.label}
		</button>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.strip {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem 0.75rem;
		}
		.place {
			font-family: var(--font-mono);
		}
		@media (hover: hover) {
			.reveal:hover {
				text-decoration-line: underline;
			}
		}
	}
</style>
