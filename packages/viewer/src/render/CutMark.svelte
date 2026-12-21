<script lang="ts">
	// Draws the mark for JSON cut short: a wavy line where the text broke off, in the warning color.
	// Drawn by CSS, so it stays out of the text that search, copying and screen readers get. Beside a
	// badge or a chip it is decoration (their text says it); alone, `label` names it.
	import { tooltip } from './tooltip.svelte.ts';

	let { label }: { label?: string } = $props();
</script>

{#if label}
	<span
		class="au-cut-mark"
		role="img"
		aria-label={label}
		{@attach tooltip(() => label)}
	></span>
{:else}
	<span
		class="au-cut-mark"
		aria-hidden="true"
	></span>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-cut-mark {
			display: inline-block;
			/* Space before the text it marks, the same beside a badge, a chip or a value. */
			margin-inline-end: 0.3em;
			font-weight: 700;
			line-height: 1;
			color: var(--color-warn);
			&::before {
				content: '⌇';
			}
		}
	}
</style>
