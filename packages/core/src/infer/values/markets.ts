// Formats markets: prices keep the instrument's digits, changes are signed, volumes and market caps
// are scanned compactly, a leverage is a multiplier.
import type { FieldOptions } from '../aui';
import type { Formatted, FormatOptions } from '../values';
import { isPlainObject } from '../guards';
import {
	CENTS_LAST,
	currencyFor,
	isCurrency,
	MICROS_LAST,
	minorDigits,
	MONEY_ANY
} from './money';
import { decimalsOf, numericOf, ownDecimals } from './number-format';
import { unitOf } from './units';
import { numberFormat } from '../../i18n/intl';

/** Lists keys that name a price: their digits are the instrument's, not a display default. */
export const PRICE_WORDS = new Set([
	'price',
	'last',
	'bid',
	'ask',
	'open',
	'high',
	'low',
	'close',
	'mark',
	'entry',
	'liquidation',
	'liq',
	'nav',
	'strike',
	'premium',
	'index',
	'settlement',
	'vwap'
]);
/** Lists keys that name a change: signed and colored, unlike a price level. */
export const CHANGE_WORDS = new Set([
	'change',
	'delta',
	'pnl',
	'gain',
	'loss',
	'profit'
]);
/** Decides whether a key is one whose numbers are scanned compactly: 41.7K, 2.7B, 1.31T. */
const isCompactKey = (words: readonly string[]): boolean =>
	words.includes('volume')
	|| words.includes('turnover')
	|| (words.includes('market') && words.includes('cap'))
	|| words.includes('fdv')
	|| (words.includes('fully') && words.includes('valuation'));

/** Finds the decimals a row's own `tickSize` states, for a price: "0.01000000" is 2. */
function tickDecimals(parent: unknown): number | undefined {
	if (!isPlainObject(parent)) return undefined;
	for (const key of ['tickSize', 'tickSz', 'pricePrecision']) {
		const v = parent[key];
		if (typeof v === 'string') {
			const m = /^\d+(?:\.(\d+))?$/.exec(v.trim());
			if (m) return Math.min(12, (m[1] ?? '').replace(/0+$/, '').length);
		}
		if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 12)
			return v;
	}
	return undefined;
}

/**
 * Returns the digits a number keeps: those it is written with (`sourceDecimals`); a price or an amount, a
 * row's tick size, else the data's own decimals (a price floors at 2, so 65,414 reads 65,414.00);
 * an amount in a named currency keeps that currency's, or more where it is written with more.
 */
export function digitsFor(
	fieldOptions: FieldOptions | undefined,
	words: readonly string[],
	parent: unknown,
	value: unknown
): number | undefined {
	if (fieldOptions?.decimals !== undefined) return undefined;
	const n = numericOf(value);
	if (n === undefined) return undefined;
	// A key that states its own scale decides its digits: cost_micros, price_cents.
	if (words.some((w) => CENTS_LAST.has(w) || MICROS_LAST.has(w)))
		return undefined;
	const written = writtenDigits(fieldOptions);
	// Or its unit: pricePerKg, volumeL.
	if (unitOf(words)) return written;
	const price = words.some((w) => PRICE_WORDS.has(w));
	const money = words.some((w) => MONEY_ANY.has(w));
	if (!price && !money) return written;
	if (price) {
		const tick = tickDecimals(parent);
		return tick ?? Math.max(2, written ?? ownDecimals(n));
	}
	// An amount in a named currency uses that currency's minor units; one without is as precise as
	// the data.
	const currency =
		fieldOptions?.currency?.toUpperCase() ?? currencyFor(words, parent);
	if (!currency) return written ?? ownDecimals(n);
	const usual = isCurrency(currency) ? minorDigits(currency) : 2;
	return written !== undefined && written > usual ? written : undefined;
}

/**
 * Returns the digits the numbers are written with, where they say what is shown: not a percentage's (0.125
 * is 12.5%) and not under a multiplier.
 */
function writtenDigits(
	fieldOptions: FieldOptions | undefined
): number | undefined {
	const d = fieldOptions?.sourceDecimals;
	if (d === undefined || fieldOptions?.format === 'percent') return undefined;
	if (fieldOptions?.multiplier !== undefined && fieldOptions.multiplier !== 1)
		return undefined;
	return d;
}

/** Writes a large scanned number: 41.7K, 2.7B, 1.31T, in the reader's locale. */
const compactText = (n: number, o: FormatOptions): string =>
	numberFormat(o.locale, {
		notation: 'compact',
		maximumFractionDigits: 2
	}).format(n);

/** Formats a leverage or a scanned number, by its key; returns undefined for any other number. */
export function marketNumber(
	n: number,
	raw: string,
	words: readonly string[],
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): Formatted | undefined {
	// A leverage is a multiplier: 4×, 10×.
	if (words.includes('leverage')) {
		return {
			kind: 'number',
			stated: true,
			text: `${numberFormat(o.locale, decimalsOf(fieldOptions, 2)).format(n)}×`,
			title: raw,
			align: 'right'
		};
	}
	// A volume or a market cap is scanned, not read: 41.7K, 2.70B, 1.31T.
	if (isCompactKey(words) && !unitOf(words)) {
		return {
			kind: 'number',
			text: compactText(n, o),
			title: raw,
			align: 'right'
		};
	}
	return undefined;
}
