<script lang="ts">
	import { sumText } from '../SumText.svelte';
	import IconX from '~icons/lucide/x';
	import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { FormulaProblemChip } from './table-menus.svelte';
	import { tick } from 'svelte';
	import { inBackground } from '../in-background';
	import { tooltip } from '../tooltip.svelte.ts';

	/**
	 * Shows the active filters as chips: click one to change it, ✕ to drop it. What went wrong with
	 * the table's formulas gets a chip each, which opens the formula.
	 */
	let {
		filters,
		labelOf,
		describe,
		onopen,
		onremove,
		onemptied,
		problems = []
	}: {
		filters: ReadonlyMap<ColumnKey, ColumnFilter>;
		labelOf: (c: ColumnKey) => string;
		describe: (c: ColumnKey, f: ColumnFilter) => string;
		onopen: (e: MouseEvent, c: ColumnKey) => void;
		onremove: (c: ColumnKey) => void;
		/** Takes the keyboard once the last chip it removed is gone. */
		onemptied?: () => void;
		/** Lists what went wrong with the table's formulas, worded, each with what opens its formula. */
		problems?: FormulaProblemChip[];
	} = $props();

	/** Holds each chip's ✕, in their order. */
	const crosses: HTMLButtonElement[] = $state([]);

	/** Drops the filter on `c`, the chip at `i`. From the keyboard, the next chip's ✕ has the focus then, or the one before. */
	async function remove(e: MouseEvent, c: ColumnKey, i: number) {
		onremove(c);
		// A click with the mouse leaves nobody's place lost.
		if (e.detail) return;
		await tick();
		const next = crosses[Math.min(i, filters.size - 1)];
		if (next) next.focus();
		else onemptied?.();
	}
</script>

{#each problems as problem (problem.text)}
	<!-- Opens the formula it is about: one the data no longer fits may have no column left to open it from. -->
	<span
		class="chip problem"
		role="status"
	>
		{#if problem.open}
			<button
				class="open"
				{@attach tooltip(() => problem.title ?? t('formula.problemOpen'))}
				onclick={problem.open}
			>
				{problem.text}
			</button>
		{:else}
			<span class="open">{problem.text}</span>
		{/if}
	</span>
{/each}

{#each filters as [c, f], i (c)}
	<span class="chip">
		<button
			class="open"
			onclick={(e) => onopen(e, c)}
		>
			{@render sumText(
				t('table.filterChip', { column: labelOf(c), filter: describe(c, f) })
			)}
		</button>
		<button
			bind:this={crosses[i]}
			class="remove screen-only"
			aria-label={t('table.removeFilter', { column: labelOf(c) })}
			onclick={(e) => inBackground(remove(e, c, i))}
		>
			<IconX
				class="icon"
				aria-hidden="true"
			/>
		</button>
	</span>
{/each}

<style>
	@layer reset, base, components;
	@layer components {
		.chip {
			display: inline-flex;
			flex-shrink: 0;
			/* A long filter wraps inside the row, its ✕ staying on the first line. */
			align-items: flex-start;
			max-width: 100%;
			overflow-wrap: anywhere;
			border: 1px solid var(--color-accent-line);
			border-radius: var(--radius-md);
			background-color: var(--color-accent-soft);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-accent);
		}
		.open {
			min-width: 0;
			padding: 0.25rem 0.25rem 0.25rem 0.5rem;
			text-align: start;
		}
		.problem {
			border-color: var(--color-warn-line);
			background-color: var(--color-warn-soft);
			color: var(--color-warn-ink);
			& .open {
				padding-right: 0.5rem;
			}
		}
		.remove {
			padding: 0.25rem 0.375rem;
			color: color-mix(in oklab, var(--color-accent) 70%, transparent);
			@media (hover: hover) {
				&:hover {
					color: var(--color-accent);
				}
			}
		}
		.remove :global(.icon) {
			width: 0.75rem;
			height: 0.75rem;
		}
	}
</style>
