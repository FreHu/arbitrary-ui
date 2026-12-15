<script lang="ts">
	import { tooltip } from '../tooltip';
	import type { Snippet } from 'svelte';
	import IconX from '~icons/lucide/x';
	import type { ChartKind } from '@arbitrary-ui/core/infer/aui';
	import {
		DATE_BUCKETS,
		type DateBucket
	} from '@arbitrary-ui/core/infer/shapes/buckets';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { ICON_BUTTON, SELECT } from './table-view';

	/**
	 * Shows, above a grouped table, the column it's grouped by, picked among the others, the period for a
	 * date column, ungrouping, and the chart (kind, measure, stacking). `children` follow in the
	 * same row.
	 */
	let {
		group,
		groupable,
		labelOf,
		ongroup,
		groupCount,
		dated,
		bucket,
		onbucket,
		onungroup,
		chart = $bindable(),
		overTime,
		spreadable,
		measures,
		measure = $bindable(),
		splits,
		split = $bindable(),
		splitLabel,
		children
	}: {
		group: ColumnKey;
		/** Lists the columns it can be grouped by instead. */
		groupable: ColumnKey[];
		labelOf: (c: ColumnKey) => string;
		ongroup: (c: ColumnKey) => void;
		groupCount: number;
		/** The grouped column holds dates, so it groups by period. */
		dated: boolean;
		bucket: DateBucket | 'exact';
		onbucket: (b: DateBucket | 'exact') => void;
		onungroup: () => void;
		chart: ChartKind | undefined;
		/** Tells whether the groups are periods of time: then a line can run over them. */
		overTime: boolean;
		/** The rows have a number column, whose values each group's box plot can show. */
		spreadable: boolean;
		measures: { key: ColumnKey; label: string; column?: ColumnKey }[];
		measure: ColumnKey;
		splits: ColumnKey[];
		split: ColumnKey | undefined;
		splitLabel: (c: ColumnKey) => string;
		children: Snippet;
	} = $props();
</script>

<div class="au-grouped tool-row">
	<label class="group-by screen-only">
		{t('group.groupedBy')}
		<select
			class="{SELECT} picked"
			value={group}
			onchange={(e) => ongroup(e.currentTarget.value as ColumnKey)}
		>
			{#each groupable as c (c)}<option value={c}>{labelOf(c)}</option>{/each}
		</select>
	</label>
	{#if dated}
		<select
			aria-label={t('group.groupDatesBy')}
			use:tooltip={t('group.groupDatesBy')}
			class={SELECT}
			value={bucket}
			onchange={(e) => onbucket(e.currentTarget.value as DateBucket | 'exact')}
		>
			{#each DATE_BUCKETS as b (b)}
				<option value={b}>{t('group.byBucket', { bucket: b })}</option>
			{/each}
			<option value="exact">{t('group.exactTime')}</option>
		</select>
	{/if}
	<!-- Beside the column it removes, the × says enough; its name and tooltip say the rest. -->
	<button
		class={ICON_BUTTON}
		aria-label={t('group.ungroup')}
		use:tooltip={t('group.ungroup')}
		onclick={onungroup}
	>
		<IconX aria-hidden="true" />
	</button>
	{#if groupCount >= 2}
		{const kinds = $derived([
			['bar', t('group.bar')],
			['column', t('group.column')],
			// A line runs over time: only when the groups are periods.
			...(overTime ? ([['line', t('group.line')]] as const) : []),
			['pie', t('group.pie')],
			['treemap', t('group.treemap')],
			...(spreadable ? ([['boxPlot', t('group.boxPlot')]] as const) : [])
		] as const)}
		<!-- One drop-down, not a button per kind: the row stays short enough for a phone. -->
		<select
			class={SELECT}
			aria-label={t('group.chartKind')}
			use:tooltip={t('group.chartKind')}
			value={chart ?? ''}
			onchange={(e) =>
				(chart = (e.currentTarget.value || undefined) as ChartKind | undefined)}
		>
			<option value="">{t('group.noChart')}</option>
			{#each kinds as [kind, name] (kind)}<option value={kind}>
					{name}
				</option>{/each}
		</select>
		<!-- What is added up and what splits it read as one phrase (Σ Revenue by channel): they wrap together. -->
		<span class="wrap-together">
			{#if chart && measures.length > 1}
				<!-- A column in several currencies is measured per currency: its first stands for it. -->
				<select
					value={(
						measures.find((m) => m.key === measure)
						?? measures.find((m) => m.column === measure)
						?? measures[0]
					).key}
					onchange={(e) => (measure = e.currentTarget.value as ColumnKey)}
					aria-label={t('group.chartMeasure')}
					class={SELECT}
				>
					{#each measures as m (m.key)}<option value={m.key}>
							{m.label}
						</option>{/each}
				</select>
			{/if}
			{#if splits.length}
				<select
					bind:value={split}
					aria-label={t('group.stackBy')}
					use:tooltip={t('group.stackByTitle')}
					class={SELECT}
				>
					<option value={undefined}>{t('group.noStacking')}</option>
					{#each splits as c (c)}<option value={c}>
							{t('group.stackedBy', { column: splitLabel(c) })}
						</option>{/each}
				</select>
			{/if}
		</span>
	{/if}
	{@render children()}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.group-by {
			display: flex;
			align-items: center;
			gap: 0.375rem;
		}
		.picked {
			font-weight: 600;
		}
	}
</style>
