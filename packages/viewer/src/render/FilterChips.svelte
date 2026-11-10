<script lang="ts">
	import IconX from '~icons/lucide/x';
	import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** The active filters as chips: click one to change it, ✕ to drop it. */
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
	<span
		class="inline-flex shrink-0 items-center rounded-md border border-accent-line bg-accent-soft text-xs text-accent"
	>
		<button
			class="py-1 pr-1 pl-2"
			onclick={(e) => onopen(e, c)}
		>
			{t('table.filterChip', { column: labelOf(c), filter: describe(c, f) })}
		</button>
		<button
			class="px-1.5 py-1 text-accent/70 hover:text-accent print:hidden"
			aria-label={t('table.removeFilter', { column: labelOf(c) })}
			onclick={() => onremove(c)}
		>
			<IconX
				class="size-3"
				aria-hidden="true"
			/>
		</button>
	</span>
{/each}
