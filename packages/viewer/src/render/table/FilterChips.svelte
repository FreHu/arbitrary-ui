<script lang="ts">
	import IconX from '~icons/lucide/x';
	import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Shows the active filters as chips: click one to change it, ✕ to drop it. */
	let {
		filters,
		labelOf,
		describe,
		onopen,
		onremove
	}: {
		filters: ReadonlyMap<ColumnKey, ColumnFilter>;
		labelOf: (c: ColumnKey) => string;
		describe: (c: ColumnKey, f: ColumnFilter) => string;
		onopen: (e: MouseEvent, c: ColumnKey) => void;
		onremove: (c: ColumnKey) => void;
	} = $props();
</script>

{#each filters as [c, f] (c)}
	<span class="chip">
		<button
			class="open"
			onclick={(e) => onopen(e, c)}
		>
			{t('table.filterChip', { column: labelOf(c), filter: describe(c, f) })}
		</button>
		<button
			class="remove screen-only"
			aria-label={t('table.removeFilter', { column: labelOf(c) })}
			onclick={() => onremove(c)}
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
