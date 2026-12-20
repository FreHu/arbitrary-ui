// Turns what is picked on a column's bars (the value distribution under a heading, the filter menu's bars) into
// the column's filter.
import {
	sameFilter,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import { edgeDay } from '@arbitrary-ui/core/infer/value-distribution';
import type { ValueText } from '@arbitrary-ui/core/infer/table';

/** Holds a span of bars: the first bar's start to the last bar's end, which is the next bar's start. */
export interface BarSpan {
	from: number;
	to: number;
	/** Marks bars of days: edges are midnights in UTC (see edgeDay). */
	dates: boolean;
	/** Marks bars of whole numbers: the span stops one below the next bar's start. */
	discrete: boolean;
}

/**
 * Makes the filter that keeps a span of bars: whole days for dates, the amounts between its edges
 * otherwise. Values ticked off in `replacing`, the filter it takes the place of, stay off when it
 * is of the same kind; the value distribution passes none and starts afresh.
 */
export function spanFilter(
	span: BarSpan,
	replacing?: ColumnFilter
): ColumnFilter {
	if (span.dates)
		return {
			kind: 'dates',
			from: edgeDay(span.from),
			to: edgeDay(span.to - 1),
			except: replacing?.kind === 'dates' ? replacing.except : undefined,
			// A weekday and hour a heatmap's cell set stay with the days.
			...(replacing?.kind === 'dates'
				? { weekday: replacing.weekday, hour: replacing.hour }
				: {})
		};
	return {
		kind: 'range',
		min: span.from,
		max: span.discrete ? span.to - 1 : span.to,
		except: replacing?.kind === 'range' ? replacing.except : undefined
	};
}

/** Holds what was clicked in a heading's value distribution: a value's share, or a bar. */
export type DistributionFilterPick =
	{ kind: 'share'; key: ValueText } | ({ kind: 'bin' } & BarSpan);

/**
 * Gives the column's filter after a click in its value distribution: the value alone, or the bar's span. A click
 * on what the column is filtered to already clears it (undefined).
 */
export function distributionFilter(
	current: ColumnFilter | undefined,
	pick: DistributionFilterPick
): ColumnFilter | undefined {
	const next: ColumnFilter =
		pick.kind === 'share'
			? { kind: 'values', keep: new Set([pick.key]) }
			: spanFilter(pick);
	return sameFilter(current, next) ? undefined : next;
}

/**
 * Gives the column's filter after a click on a weekday × hour heatmap's cell: the days it keeps already,
 * now only on that weekday at that hour. A click on the cell it keeps already takes the weekday and hour off again.
 */
export function weekHourFilter(
	current: ColumnFilter | undefined,
	weekday: number,
	hour: number
): ColumnFilter | undefined {
	const days = current?.kind === 'dates' ? current : undefined;
	if (days?.weekday === weekday && days.hour === hour) {
		return days.from || days.to || days.except?.length
			? { ...days, weekday: undefined, hour: undefined }
			: undefined;
	}
	return { ...days, kind: 'dates', weekday, hour };
}
