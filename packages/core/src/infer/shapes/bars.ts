import { t } from '../../i18n/language.svelte';
import { internalKey } from '../guards';
import { amountIn } from '../values/money';
import { exactSum } from '../exact-sum';
import { valueText } from '../table';
import { isPrimitive } from '../shape';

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
	/** Holds one per series, in series order. */
	values: number[];
	total: number;
}

export interface Stack {
	series: Series[];
	bars: Bar[];
	/** Marks that the last series is "Other", drawn neutral. */
	other: boolean;
	/** Marks that segments summing below zero were left out, since they can't stack (`stackable`). */
	clipped: boolean;
	/** Marks that values of the measure that aren't amounts ("n/a", null) were left out. */
	notAmounts: boolean;
}

export interface Group {
	label: string;
	members: Record<string, unknown>[];
}

/** Returns a member's share of the measure: one for a count, else its amount in `measure`, if it has one. */
function amount(m: Record<string, unknown>, measure: string | undefined) {
	if (measure === undefined) return 1;
	return amountIn(m[measure]);
}

/**
 * Splits each group's members by `split` into one segment per value, the values ordered by their
 * total, largest first, so the biggest series sits on the baseline where it reads best. Each segment is
 * its rows' sum, negatives included: lines and bars side by side draw it as it is, a stack through
 * `stackable`.
 */
export function stackBars(
	groups: Group[],
	split: string,
	measure: string | undefined,
	label: (raw: unknown) => string
): Stack {
	const totals = new Map<string, { raw: unknown; total: number }>();
	let notAmounts = false;
	const per = groups.map((g) => {
		// Each segment's amounts, added once at the end as written (exactSum): its length and its CSV.
		const amounts = new Map<string, number[]>();
		for (const m of g.members) {
			const k = valueText(m[split]);
			const n = amount(m, measure);
			if (n === undefined) {
				notAmounts = true;
				continue;
			}
			const list = amounts.get(k);
			if (list) list.push(n);
			else amounts.set(k, [n]);
			const t = totals.get(k);
			if (t) t.total += n;
			else totals.set(k, { raw: m[split], total: n });
		}
		return new Map(
			[...amounts].map(([k, list]) => [k, Number(exactSum(list))])
		);
	});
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
		const values = kept.map(([k]) => per[i].get(k) ?? 0);
		if (fold) {
			const rest: number[] = [];
			for (const [k, n] of per[i]) if (!keptKeys.has(k)) rest.push(n);
			values.push(Number(exactSum(rest)));
		}
		return {
			label: g.label,
			values,
			total: Number(exactSum(values))
		};
	});
	return {
		series,
		bars,
		other: fold,
		clipped: false,
		notAmounts
	};
}

/**
 * Draws each segment that sums below zero as zero, since a stack can't hold it, and marks the stack
 * `clipped` when one did. A segment whose positives outweigh its negatives keeps its net amount.
 */
export function stackable(stack: Stack): Stack {
	let clipped = stack.clipped;
	const bars = stack.bars.map((b) => {
		if (b.values.every((v) => v >= 0)) return b;
		clipped = true;
		const values = b.values.map((v) => Math.max(0, v));
		return { ...b, values, total: Number(exactSum(values)) };
	});
	return { ...stack, bars, clipped };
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
