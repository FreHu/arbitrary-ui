import { copyKeepingWritten } from './written-digits';
import { amountOf, isFiniteNumber } from '../guards';
import { keyWords } from '../keys';
import { columnKey, type ColumnKey, type Row } from '../shape';
import type { FieldOptions } from '../aui';
import { maskOne } from './mask-one';
import { ownDecimals } from './number-format';
import {
	currencyIn,
	currencyOf,
	isCurrency,
	isSharedSign,
	minorDigits,
	type WholeAmount
} from './money';
import { certain } from './multiplier';
import { columnType } from '../column-type';
import { firstSample } from '../sample.svelte';
import { cellAmounts } from '../shown-amounts';
import { own as ownEntry, setOwn } from '../record';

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

/** Holds the decimals of a currency no standard gives a minor unit, such as BTC: a coin's hundred-millionth. */
const COIN_PLACES = 8;

/** Counts the decimals an amount has, however small it is: 18 for one of 18 decimals. */
const placesIn = (n: number) => ownDecimals(n, Infinity);

/**
 * Returns an amount in the target currency, or undefined when the row lacks what the conversion needs. It is rounded
 * to that currency's minor units like any converted price, or to the decimals the column's amounts have where this
 * one's go past its own currency's: $0.000135 isn't €0.00. Rounding also drops float noise (1595.92 × 0.9213 = 1470.3210960000001)
 * that raw exports would otherwise show. `source`: the amount as its cell shows it (cellAmounts). `finest`: the most
 * decimals an amount of its column has. A file drops the last zero of 0.000270, which is no coarser than the 0.000135
 * beside it.
 */
export function convertValue(
	source: Pick<WholeAmount, 'amount' | 'currency'> | undefined,
	cells: Record<string, unknown>,
	c: Conversion,
	own = source ? placesIn(source.amount) : 0,
	finest = own
): number | undefined {
	if (!source) return undefined;
	const { amount, currency: from } = source;
	const to = c.to?.toUpperCase();
	if (from && to && from === to) return amount;
	let out: number | undefined;
	if (c.rate) {
		const r = amountOf(cells[c.rate]);
		if (r === undefined || (c.divide && r === 0)) return undefined;
		out = c.divide ? amount / r : amount * r;
	} else if (c.rates && from) {
		const r = ownEntry(c.rates, from) ?? ownEntry(c.rates, from.toLowerCase());
		out = isFiniteNumber(r) ? amount * r : undefined;
	}
	if (out === undefined) return undefined;
	const places = Math.max(
		to && !isCurrency(to) ? COIN_PLACES : minorDigits(to, 4),
		own > minorDigits(from) ? finest : 0
	);
	const f = 10 ** places;
	const scaled = Math.round(out * f);
	// Past the digits a double holds there is nothing left to round.
	return Number.isSafeInteger(scaled) ? scaled / f : certain(out);
}

/**
 * Finds the sign that keeps amounts of column `source` from being converted by a table of rates: `$` is written in
 * several countries, so no rate is its. Undefined where there is none.
 */
export function signWithoutRate(
	rows: readonly Row[],
	source: string,
	{ rate, rates = {} }: Conversion,
	fieldOptions: FieldOptions | undefined
): string | undefined {
	if (rate) return undefined;
	for (const { cells } of rows) {
		const currency = currencyIn(source, cells, fieldOptions);
		if (currency && isSharedSign(currency) && !Object.hasOwn(rates, currency))
			return currency;
	}
	return undefined;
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
		([src]) => !rows.some((r) => Object.hasOwn(r.cells, columns.get(src)!))
	);
	if (missing.length === 0) return { rows, columns };
	const sources = missing.map(([src, c]) => {
		const read = cellAmounts(rows, src, optionsOf(src));
		const amounts = rows.map((r) => read(r.cells));
		const places = amounts.map((a) => (a ? placesIn(a.amount) : 0));
		const finest = places.reduce((most, n) => Math.max(most, n), 0);
		return { to: columns.get(src)!, c, amounts, places, finest };
	});
	return {
		columns,
		rows: rows.map((r, i) => {
			const cells = copyKeepingWritten(r.cells);
			for (const { to, c, amounts, places, finest } of sources) {
				const v =
					convertValue(amounts[i], r.cells, c, places[i], finest) ?? null;
				const mask = optionsOf(to)?.mask;
				setOwn(cells, to, mask && v !== null ? maskOne(v, mask) : v);
			}
			return { key: r.key, cells };
		})
	};
}

const FX_WORDS = new Set(['exchange', 'fx', 'conversion', 'currency']);

/**
 * Finds a field named like a per-row exchange rate (`exchangeRate`, `fx_rate`, `fx`) whose column is amounts
 * (columnType).
 */
export function detectRateField(rows: Row[]): ColumnKey | undefined {
	const keys = new Set(firstSample(rows).flatMap((r) => Object.keys(r.cells)));
	for (const k of keys) {
		const words = keyWords(k);
		const named =
			words.join('') === 'fx'
			|| (words.includes('rate') && words.some((w) => FX_WORDS.has(w)));
		if (named && columnType(rows, k, undefined).kind === 'measure')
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
