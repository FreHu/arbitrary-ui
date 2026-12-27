import { t } from '../../i18n/language.svelte';
import { internalKey } from '../guards';
import { exactSum } from '../exact-sum';
import { valueText } from '../table';
import { isPrimitive } from '../shape';
import type { PeriodSpan } from './buckets';

/** Limits series to one color per validated palette slot; past that, the smallest series fold into "Other". */
export const MAX_SERIES = 8;
/** Limits a split column's values: more than this makes a legend nobody can match to colors. */
const MAX_SPLIT_VALUES = 12;
/** Counts the rows splitCandidates reads. */
export const SPLIT_SAMPLE = 2000;

export interface Series {
	key: string;
	label: string;
	/** Names the series folded into this one when it is "Other", the biggest first. */
	folded?: string[];
}

export interface Bar {
	label: string;
	/** Holds the source group key when built from grouped rows, for filtering back to those rows. */
	key?: string;
	/** Holds the period it is over, in a chart over time; unset for the group without a date. */
	span?: PeriodSpan;
	/** Holds one per series, in series order; NaN throughout for a group with nothing the chart counts, which is no 0. */
	values: number[];
	total: number;
}

export interface Stack {
	series: Series[];
	bars: Bar[];
	/** Marks that the last series is "Other", drawn neutral. */
	other: boolean;
	/** Marks that values of the measure that aren't amounts ("n/a", null) were left out. */
	notAmounts: boolean;
}

export interface Group {
	label: string;
	key?: string;
	span?: PeriodSpan;
	members: Record<string, unknown>[];
}

/** Returns a member's share of the measure: one for a count, else its amount in `measure`, if it has one. */
function amount(
	m: Record<string, unknown>,
	measure: string | undefined,
	read: (v: unknown) => number | undefined
) {
	return measure === undefined ? 1 : read(m[measure]);
}

/**
 * Splits each group's members by `split` into one segment per value, the values ordered by their
 * size, largest first, so the biggest series sits by the zero line where it reads best. Each segment
 * is its rows' sum, negatives included: a stack draws it above zero or below. A series' size counts
 * each of its segments as far from zero as it is, so a mostly negative one isn't ranked last (nor
 * folded into "Other") for being negative.
 */
export function stackBars(
	groups: Group[],
	split: string,
	measure: string | undefined,
	label: (raw: unknown) => string,
	/** Reads the measure's amounts, as its column's cells show them. */
	read: (v: unknown) => number | undefined,
	/** Tells which members the chart counts, where some are of another kind than it draws. */
	counts?: (r: { cells: Record<string, unknown> }) => boolean
): Stack {
	/** Holds each value's first raw form, for its label, and its size once the segments are summed. */
	const totals = new Map<string, { raw: unknown; total: number }>();
	let notAmounts = false;
	const per = groups.map((g) => {
		// Each segment's amounts, added once at the end as written (exactSum): its length and its CSV.
		const amounts = new Map<string, number[]>();
		for (const m of g.members) {
			const k = valueText(m[split]);
			if (counts?.({ cells: m }) === false) continue;
			const n = amount(m, measure, read);
			if (n === undefined) {
				notAmounts = true;
				continue;
			}
			const list = amounts.get(k);
			if (list) list.push(n);
			else amounts.set(k, [n]);
			if (!totals.has(k)) totals.set(k, { raw: m[split], total: 0 });
		}
		return new Map(
			[...amounts].map(([k, list]) => [k, Number(exactSum(list))])
		);
	});
	for (const segments of per)
		for (const [k, n] of segments) totals.get(k)!.total += Math.abs(n);
	const ranked = [...totals].sort(([, a], [, b]) => b.total - a.total);
	const fold = ranked.length > MAX_SERIES;
	const kept = fold ? ranked.slice(0, MAX_SERIES - 1) : ranked;
	const named = ([key, { raw }]: (typeof ranked)[number]) =>
		key === '' ? t('common.empty') : label(raw);
	const series: Series[] = kept.map((r) => ({ key: r[0], label: named(r) }));
	if (fold)
		series.push({
			key: internalKey('other'),
			label: t('group.other', { count: ranked.length - kept.length }),
			folded: ranked.slice(kept.length).map(named)
		});
	const keptKeys = new Set(kept.map(([k]) => k));
	const bars = groups.map((g, i) => {
		const none = g.members.length > 0 && !per[i].size;
		const values = kept.map(([k]) => (none ? NaN : (per[i].get(k) ?? 0)));
		if (fold) {
			const rest: number[] = [];
			for (const [k, n] of per[i]) if (!keptKeys.has(k)) rest.push(n);
			values.push(none ? NaN : Number(exactSum(rest)));
		}
		return {
			label: g.label,
			...(g.key !== undefined ? { key: g.key } : {}),
			...(g.span && { span: g.span }),
			values,
			total: none ? NaN : Number(exactSum(values))
		};
	});
	return {
		series,
		bars,
		other: fold,
		notAmounts
	};
}

/** Finds columns worth splitting bars by: a handful of distinct plain values. */
export function splitCandidates<C extends string>(
	rows: Record<string, unknown>[],
	columns: C[]
): C[] {
	const sample = rows.slice(0, SPLIT_SAMPLE);
	return columns.filter((c) => {
		const seen = new Set<string>();
		for (const r of sample) {
			const v = r[c];
			if (!isPrimitive(v)) return false;
			seen.add(valueText(v));
			if (seen.size > MAX_SPLIT_VALUES) return false;
		}
		return seen.size >= 2;
	});
}
