<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from '../lazy';
	const GraphView = lazy(() => import('../diagram/GraphView.svelte'));
	const HistogramChart = lazy(() => import('../charts/HistogramChart.svelte'));
	const ScatterChart = lazy(() => import('../charts/ScatterChart.svelte'));
	const Heatmap = lazy(() => import('../charts/Heatmap.svelte'));
</script>

<script lang="ts">
	import type { Label } from '@arbitrary-ui/core/infer/keys';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import {
		hourSpan,
		weekdayName,
		type ColumnFilter
	} from '@arbitrary-ui/core/infer/filters';
	import {
		HOURS,
		WEEKDAYS,
		WORKING_WEEK
	} from '@arbitrary-ui/core/infer/shapes/week-hours';
	import { dateFormat } from '@arbitrary-ui/core/i18n/intl';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter } from '../context';
	import type { BarSpan } from './distribution-filter';
	import type { TableChartState } from './table-charts.svelte';

	let {
		charts,
		labelOf,
		filterOf,
		onpickhist,
		onpickweek
	}: {
		charts: TableChartState;
		labelOf: (c: ColumnKey) => Label;
		/** Gives a column's filter, for the heatmap to mark the cell it keeps. */
		filterOf?: (c: ColumnKey) => ColumnFilter | undefined;
		/** Filters the table to the rows in a clicked histogram bin. */
		onpickhist?: (column: ColumnKey, bin: BarSpan) => void;
		/** Filters the table to the rows on a clicked heatmap cell's weekday and hour (1 Monday to 7 Sunday, 0–23). */
		onpickweek?: (column: ColumnKey, weekday: number, hour: number) => void;
	} = $props();

	const count = countFormatter();
	const week = $derived(charts.weekHours);
	/** Names the heatmap's rows and columns in the UI's language: Mon … Sun, 12 AM … 11 PM. */
	const weekAxes = $derived.by(() => {
		const hour = dateFormat(uiLanguage(), { hour: 'numeric', timeZone: 'UTC' });
		return {
			rows: {
				key: 'weekday',
				values: Array.from({ length: WEEKDAYS }, (_, i) =>
					weekdayName(i + 1, 'short')
				)
			},
			columns: {
				key: 'hour',
				values: Array.from({ length: HOURS }, (_, h) =>
					hour.format(Date.UTC(2024, 0, 1, h))
				)
			}
		};
	});
	const W = WORKING_WEEK;
	const workingKey = $derived(
		t('chart.workingWeek', {
			days: `${weekdayName(W.firstDay, 'short')} – ${weekdayName(W.lastDay, 'short')}`,
			hours: hourSpan(W.fromHour, W.toHour)
		})
	);
	const weekPicked = $derived.by(() => {
		const f = week && filterOf?.(week.column);
		return f?.kind === 'dates'
			&& f.weekday !== undefined
			&& f.hour !== undefined
			? { r: f.weekday - 1, c: f.hour }
			: undefined;
	});

	/** Lists the columns a scatter's axis can take: any amount but the other axis's, and `more`. */
	const axisChoices = (other: ColumnKey, more: ColumnKey[] = []) =>
		[...charts.plottable(), ...more]
			.filter((c) => c !== other)
			.map((c) => ({ key: c, label: labelOf(c) }));

	const hist = $derived(charts.hist);
	const scatters = $derived(charts.scatter);
	/** Holds the columns the graph joins, where the table has both. */
	const ends = $derived(
		charts.graphEnds?.every((c) => charts.has(c)) ? charts.graphEnds : undefined
	);
	/** Lists the columns one end of the graph can take. */
	const endChoices = (current: ColumnKey, other: ColumnKey) =>
		charts
			.graphColumns(current, other)
			.map((c) => ({ key: c, label: labelOf(c) }));
</script>

{#if week}
	<Heatmap
		grid={week.grid}
		axes={weekAxes}
		title={week.title}
		labels={{ rows: t('chart.weekday'), columns: t('chart.hour') }}
		axesInTitle
		outline={{
			rows: [W.firstDay - 1, W.lastDay],
			columns: [W.fromHour, W.toHour],
			key: workingKey
		}}
		note={week.untimed
			? t('chart.untimed', { count: week.untimed, n: count(week.untimed) })
			: undefined}
		picked={weekPicked}
		onpick={onpickweek
			? (r, c) => onpickweek(week.column, r + 1, c)
			: undefined}
		onclose={() => (charts.weekColumn = undefined)}
	/>
{/if}
{#each hist as h (h.key)}
	<HistogramChart
		data={h.data}
		title={h.title}
		format={h.format}
		onclose={() => (charts.histColumn = undefined)}
		onpick={onpickhist && charts.histColumn
			? (i) =>
					onpickhist(charts.histColumn!, {
						from: h.data.edges[i],
						to: h.data.edges[i + 1],
						dates: false,
						discrete: h.data.discrete
					})
			: undefined}
	/>
{/each}
{#each charts.scatterOf ? scatters : [] as scatter (scatter.key)}
	<ScatterChart
		points={scatter.points}
		nothing={scatter.nothing}
		formatDate={scatter.formatDate}
		locale={charts.locale}
		series={scatter.series}
		title={scatter.title}
		xLabel={labelOf(scatter.x)}
		yLabel={labelOf(scatter.y)}
		quadrants={scatter.quadrants}
		split={scatter.split}
		formatX={scatter.formatX}
		formatY={scatter.formatY}
		xOptions={axisChoices(scatter.y, charts.dateColumns())}
		bind:x={
			() => scatter.x,
			(v) => (charts.scatterOf = { ...charts.scatterOf!, x: v as ColumnKey })
		}
		yOptions={axisChoices(scatter.x)}
		bind:y={
			() => scatter.y,
			(v) => (charts.scatterOf = { ...charts.scatterOf!, y: v as ColumnKey })
		}
		colorOptions={charts.colorColumns.map((c) => ({
			key: c,
			label: labelOf(c)
		}))}
		bind:color={
			() => scatter.color,
			(v) =>
				(charts.scatterOf = {
					...charts.scatterOf!,
					color: v as ColumnKey | undefined
				})
		}
		onclose={() => (charts.scatterOf = undefined)}
	/>
{/each}
{#if ends}
	<GraphView
		graph={charts.graph}
		title={charts.graphTitle(ends, !!charts.graph?.tree)}
		fromOptions={endChoices(ends[0], ends[1])}
		bind:from={
			() => ends[0], (v) => charts.openGraph([v as ColumnKey, ends[1]])
		}
		toOptions={endChoices(ends[1], ends[0])}
		bind:to={() => ends[1], (v) => charts.openGraph([ends[0], v as ColumnKey])}
		onclose={() => charts.closeGraph()}
	/>
{/if}
