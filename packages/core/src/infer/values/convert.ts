import { copyKeepingWritten } from './written-digits';
import { amountOf, isFiniteNumber } from '../guards';
import { keyWords } from '../keys';
import { columnKey, type ColumnKey, type Row } from '../shape';
import type { FieldOptions } from '../aui';
import { maskOne } from './mask-one';
import { currencyOf, minorDigits } from './money';
import { shownNumber } from './multiplier';

/**
 * Describes how to turn a money column into one currency. Either a per-row rate field or a fixed table.
 * A rate field multiplies by default (`amount × rate`); `divide` covers "units per target" rates.
 */
export interface Conversion {
	to?: string;
	/** Names the field on each row holding its rate. */
	rate?: string;
	/** Holds fixed rates keyed by the row's currency: 1 unit of key = value units of `to`. */
	rates?: Record<string, number>;
	divide?: boolean;
}

/**
 * Returns the value in the target currency, rounded to its minor units like any converted price, or
 * undefined when the row lacks what the conversion needs. Rounding also drops float noise
 * (1595.92 × 0.9213 = 1470.3210960000001) that raw exports would otherwise show. `fieldOptions`: the money
 * column's, whose `multiplier` makes its amounts what they show.
 */
export function convertValue(
	value: unknown,
	cells: Record<string, unknown>,
	c: Conversion,
	fieldOptions?: FieldOptions
): number | undefined {
	const written = amountOf(value);
	if (written === undefined) return undefined;
	const n = shownNumber(written, fieldOptions);
	const from = currencyOf(cells);
	const to = c.to?.toUpperCase();
	if (from && to && from === to) return n;
	let out: number | undefined;
	if (c.rate) {
		const r = amountOf(cells[c.rate]);
		if (r === undefined || (c.divide && r === 0)) return undefined;
		out = c.divide ? n / r : n * r;
	} else if (c.rates && from) {
		const r = c.rates[from] ?? c.rates[from.toLowerCase()];
		out = isFiniteNumber(r) ? n * r : undefined;
	}
	if (out === undefined) return undefined;
	const f = 10 ** minorDigits(to, 4);
	return Math.round(out * f) / f;
}

/** Returns the key of the column holding `source` converted, e.g. `amount_EUR`. */
export const convertedKey = (source: string, c: Conversion): ColumnKey =>
	columnKey(`${source}_${c.to?.toUpperCase() ?? 'converted'}`);

/**
 * Adds one converted column per conversion, next to its source; the source stays untouched.
 * Values that can't be converted are null, so totals skip them instead of adding the wrong unit.
 * If rows already carry the converted column (nested tables of converted rows), it is reused. `optionsOf`
 * gives a column's options, a converted one's among them.
 */
export function addConvertedColumns(
	rows: Row[],
	conversions: Map<string, Conversion>,
	optionsOf: (column: string) => FieldOptions | undefined
): { rows: Row[]; columns: Map<string, ColumnKey> } {
	const columns = new Map(
		[...conversions].map(([src, c]) => [src, convertedKey(src, c)])
	);
	const missing = [...conversions].filter(
		([src]) => !rows.some((r) => columns.get(src)! in r.cells)
	);
	if (missing.length === 0) return { rows, columns };
	return {
		columns,
		rows: rows.map((r) => {
			const cells = copyKeepingWritten(r.cells);
			for (const [src, c] of missing) {
				const to = columns.get(src)!;
				const v =
					convertValue(r.cells[src], r.cells, c, optionsOf(src)) ?? null;
				const mask = optionsOf(to)?.mask;
				cells[to] = mask && v !== null ? maskOne(v, mask) : v;
			}
			return { key: r.key, cells };
		})
	};
}

const FX_WORDS = new Set(['exchange', 'fx', 'conversion', 'currency']);

/** Finds a numeric field named like a per-row exchange rate: `exchangeRate`, `fx_rate`, `fx`. */
export function detectRateField(rows: Row[]): ColumnKey | undefined {
	const sample = rows.slice(0, 200);
	const keys = new Set(sample.flatMap((r) => Object.keys(r.cells)));
	for (const k of keys) {
		const words = keyWords(k);
		const named =
			words.join('') === 'fx'
			|| (words.includes('rate') && words.some((w) => FX_WORDS.has(w)));
		if (
			named
			&& sample.every(
				(r) => r.cells[k] == null || typeof r.cells[k] === 'number'
			)
		)
			return columnKey(k);
	}
	return undefined;
}

/** Finds the currency whose rows carry rate 1, i.e. the base the rates point to. */
export function baseCurrency(
	rows: Row[],
	rateField: string
): string | undefined {
	const counts = new Map<string, number>();
	for (const r of rows) {
		if (r.cells[rateField] !== 1) continue;
		const c = currencyOf(r.cells);
		if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
	}
	return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Puts each converted column right after its source, also when the rows already carried it. */
export function withConversions(
	columns: ColumnKey[],
	converted: ReadonlyMap<string, ColumnKey>
): ColumnKey[] {
	const keys = new Set(converted.values());
	return columns
		.filter((c) => !keys.has(c))
		.flatMap((c) => {
			const key = converted.get(c);
			return key ? [c, key] : [c];
		});
}
