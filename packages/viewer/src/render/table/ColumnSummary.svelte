<script lang="ts">
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
	import {
		commonFields,
		type ColumnKind,
		type ColumnReads
	} from '@arbitrary-ui/core/infer/table';
	import { columnSummaryRows, SUMMARY_COLUMNS } from './column-summary';
	import { countFormatter, settings } from '../context';
	import { currencySplit, totalText, unitSplit } from './table-figures';
	import TableView from './TableView.svelte';

	/**
	 * Shows the summary of every column in the table's place: one row per column, with its counts and
	 * where its values lie. It is a table itself, so it sorts, copies and exports. Over the rows the
	 * search and filters leave.
	 */
	let {
		rows,
		columns,
		labelOf,
		kindOf,
		readsOf,
		optionsOf,
		path,
		depth,
		nested,
		onclose
	}: {
		rows: Row[];
		columns: ColumnKey[];
		labelOf: (c: ColumnKey) => string;
		kindOf: (c: ColumnKey) => ColumnKind;
		/** Gives the reader of a column of dates. */
		readsOf: (c: ColumnKey) => ColumnReads;
		optionsOf: (c: ColumnKey) => FieldOptions | undefined;
		path: Path;
		depth: number;
		nested: boolean;
		/** Shows the rows again in the summary's place. */
		onclose: () => void;
	} = $props();

	const s = settings();
	const count = countFormatter();

	const summary = $derived.by(() => {
		// The shared fields of each set of rows a figure is over: all of them, or one currency's.
		const shared = new WeakMap<Row[], Record<string, unknown>>();
		const sharedOf = (of: Row[]) => {
			let f = shared.get(of);
			if (!f) shared.set(of, (f = commonFields(of)));
			return f;
		};
		return columnSummaryRows({
			rows,
			columns,
			labelOf,
			kindOf,
			readsOf,
			// Written as the column writes its totals: a price with its currency, a duration in its unit.
			text: (c, v, of) =>
				totalText(
					c,
					'avg',
					v,
					of,
					readsOf(c),
					sharedOf(of),
					s.format,
					optionsOf(c)
				).text,
			currencies: (c) =>
				kindOf(c) === 'measure'
					? (unitSplit(c, rows, readsOf(c))
						?? currencySplit(c, rows, s.format, optionsOf(c)))
					: undefined,
			labelIn: (c, currency) =>
				t('table.inCurrency', { measure: labelOf(c), currency })
		});
	});

	const labels = $derived({
		column: t('table.summaryColumn'),
		count: t('aggregate.count'),
		empty: t('table.emptyCount'),
		distinct: t('aggregate.distinct'),
		mean: t('aggregate.average'),
		stdev: t('aggregate.stdev'),
		min: t('aggregate.min'),
		q1: t('aggregate.q1'),
		median: t('aggregate.median'),
		q3: t('aggregate.q3'),
		max: t('aggregate.max')
	});
</script>

{#snippet about()}
	<p class="summary-line">
		<span>
			{t('table.summaryOf', {
				columns: count(columns.length),
				columnCount: columns.length,
				rows: count(rows.length),
				rowCount: rows.length
			})}
		</span>
		<button
			class="link"
			onclick={onclose}
		>
			{t('table.showItems')}
		</button>
	</p>
{/snippet}

<div class="column-summary">
	<TableView
		columns={SUMMARY_COLUMNS}
		rows={summary}
		{path}
		{labels}
		groupable={false}
		{depth}
		{nested}
		belowToolbar={about}
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* The figures are written as shown in each column, so as text; they line up as the numbers they are. */
		.column-summary
			:global(
				:is(td, th):is(
					[data-key='mean'],
					[data-key='stdev'],
					[data-key='min'],
					[data-key='q1'],
					[data-key='median'],
					[data-key='q3'],
					[data-key='max']
				)
			) {
			text-align: right;
			font-variant-numeric: tabular-nums;
		}
		.summary-line {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 0.75rem;
			align-items: baseline;
			margin: 0 0 0.5rem;
			font-size: var(--text-sm);
			color: var(--color-muted);
		}
	}
</style>
