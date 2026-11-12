<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { TOGGLES, type ComparisonRules } from './comparison-rules.svelte';
	import { floating } from './floating';
	import { BUTTON } from './table-view';

	/**
	 * A comparison's "Ignore…" button and its menu: letter case, spaces at the ends of text, the
	 * order of lists, small differences in numbers. Fields not compared go in the hints.
	 */
	let { rules }: { rules: ComparisonRules } = $props();

	/** Where the popup opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();
	const labels = {
		ignoreCase: 'compare.ignoreCase',
		trim: 'compare.trim',
		unordered: 'compare.unordered'
	} as const;
</script>

<button
	bind:this={button}
	class="au-compare-menu inline-flex shrink-0 items-center gap-1 {BUTTON}"
	aria-expanded={at !== undefined}
	use:tooltip={t('compare.ignoreTitle')}
	onclick={() => {
		if (at) at = undefined;
		else {
			const r = button!.getBoundingClientRect();
			at = { x: r.left, y: r.bottom + 4 };
		}
	}}
>
	{t('compare.ignore')}
	{#if rules.count}
		<span class="rounded bg-tint px-1 tabular-nums">{rules.count}</span>
	{/if}
</button>
{#if at}
	<div
		use:floating={{
			...at,
			anchor: button,
			onclose: () => (at = undefined),
			focus: 'input'
		}}
		class="fixed z-50 flex w-64 flex-col gap-2 rounded-lg border border-line bg-surface p-3 text-xs shadow-lg"
		role="dialog"
		aria-label={t('compare.ignoreMenu')}
	>
		{#each TOGGLES as k (k)}
			<label class="flex items-center gap-2">
				<input
					type="checkbox"
					class="accent-accent-solid"
					checked={!!rules.current[k]}
					onchange={(e) => rules.set(k, e.currentTarget.checked)}
				/>
				{t(labels[k])}
			</label>
		{/each}
		<label class="flex flex-col gap-1">
			{t('compare.tolerance')}
			<input
				type="number"
				min="0"
				step="any"
				class="rounded-md border border-line bg-surface px-2 py-1"
				value={rules.current.tolerance ?? ''}
				onchange={(e) => {
					const n = e.currentTarget.valueAsNumber;
					rules.set('tolerance', Number.isFinite(n) && n >= 0 ? n : undefined);
				}}
			/>
		</label>
	</div>
{/if}
