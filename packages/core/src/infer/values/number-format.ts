// Formats numbers for a cell: grouped decimals, digits the options set, percentages, and as written.
import type { FieldOptions, PercentScale } from '../aui';
import type { Formatted, FormatOptions, UnclearFix } from '../values';
import { amountOf } from '../guards';
import { numberFormat } from '../../i18n/intl';
import type { DecimalText } from './written-digits';

/** Reads a number from a number or a string that is only one; a bigint past a double's range is Infinity. */
export const numericOf = (value: unknown): number | undefined =>
	typeof value === 'bigint' ? Number(value) : amountOf(value);

/**
 * Counts the digits after the point a number has, to the 15 significant digits a double holds: 0.000135
 * has 6, 1.5e-7 has 8, and a sum's float noise (28424.850000000002) is 28424.85's 2. `limit`: the most
 * it answers, by default as many as a cell shows.
 */
export function ownDecimals(n: number, limit = 12): number {
	if (Number.isInteger(n)) return 0;
	// Prices, the common case, without a text for each.
	if (Math.abs(n) < 1e12 && Math.round(n * 100) / 100 === n)
		return Math.round(n * 10) / 10 === n ? 1 : 2;
	const s = String(Number(Math.abs(n).toPrecision(15)));
	const m = /^\d+(?:\.(\d+))?(?:e-(\d+))?$/.exec(s);
	return m ? Math.min(limit, (m[1]?.length ?? 0) + Number(m[2] ?? 0)) : 0;
}

/**
 * Formats a number as grouped decimals, or scientific notation where fixed digits would show 0 or hundreds
 * of digits. Given as text (digits a double doesn't hold all of), Intl formats the text digit for digit.
 */
export function formatNumber(
	n: number | DecimalText,
	o: FormatOptions,
	fieldOptions: FieldOptions | undefined
): string {
	const abs = Math.abs(Number(n));
	if (
		fieldOptions?.decimals === undefined
		&& (abs >= 1e21 || (abs > 0 && abs < 1e-6))
	)
		return numberFormat(o.locale, {
			notation: 'scientific',
			maximumFractionDigits: 4
		}).format(n);
	return numberFormat(o.locale, decimalsOf(fieldOptions, 6)).format(n);
}

/** Holds the most fraction digits Intl.NumberFormat takes; more throws a RangeError. */
export const MAX_DECIMALS = 100;

export function decimalsOf(
	fieldOptions: FieldOptions | undefined,
	max: number
): Intl.NumberFormatOptions {
	const grouping = groupingOf(fieldOptions);
	if (fieldOptions?.decimals === undefined)
		return { ...grouping, maximumFractionDigits: max };
	// Hosts and sidecars hand options over without parseAui: held to the range here too.
	const d = Math.min(
		Math.max(Math.trunc(fieldOptions.decimals) || 0, 0),
		MAX_DECIMALS
	);
	const least = fieldOptions.look?.least ?? d;
	return {
		...grouping,
		minimumFractionDigits: Math.min(least, d),
		maximumFractionDigits: d
	};
}

/** Says how Intl separates thousands where a file's format leaves the separator out, and how far it fills with zeros (NumberLook). */
export function groupingOf(
	fieldOptions: FieldOptions | undefined
): Intl.NumberFormatOptions {
	const { ungrouped, digits } = fieldOptions?.look ?? {};
	return {
		...(digits && { minimumIntegerDigits: Math.min(digits, 21) }),
		...(ungrouped && {
			useGrouping: ungrouped === 'always' ? false : ('min2' as const)
		})
	};
}

/** Shows a number as written, marking its column with why and the option that would settle it. */
export const asWritten = (
	n: number,
	unclear: string,
	o: FormatOptions,
	unclearFix?: UnclearFix
): Formatted => ({
	kind: 'number',
	text: numberFormat(o.locale, {}).format(n),
	title: unclear,
	unclear,
	unclearFix,
	align: 'right'
});

export const percentText = (
	n: number,
	scale: PercentScale,
	raw: string,
	o: FormatOptions,
	digits: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }
): Formatted => ({
	kind: 'percent',
	text: numberFormat(o.locale, { style: 'percent', ...digits }).format(
		scale === 'fraction' ? n : n / 100
	),
	title: raw,
	align: 'right',
	scale
});
