// Reads the amounts a column writes as text as its cells show them: `"9.50"` under `price`, `PT45M`, `9%`,
// `1,234.50`. Whatever counts with such a cell (a formula, a total, a filter, a chart) reads it here, as
// shownTimes does for dates, so it counts what the cell shows. Text the cell shows as text has no amount:
// an area code, a ZIP, `6,420`, which reads two ways, and anything forced to text.
import type { FieldOptions } from './aui';
import { NUMERIC_STRING } from './guards';
import {
	formatValue,
	GROUPED_NUMBER,
	PERCENT_STRING,
	type Kind
} from './values';
import { parseDuration } from './values/durations';
import { currencyIn, statesScale } from './values/money';
import { localNumbers } from './values/numerals';
import { keyWords } from './keys';

/** Holds the amount a cell's text shows. */
export interface ShownAmount {
	/** Holds the number: as written, or a duration's milliseconds where the text states its length (`span`). */
	n: number;
	/** Says the text states a length of time (`PT45M`, `1:05:00`), whatever unit the column's numbers count in. */
	span?: true;
	/** Says the length has months or years, so `n` is only an estimate. */
	calendar?: true;
	/** Says the text states a percentage (`9%`). */
	percent?: true;
	/** Names the currency of an amount of money, as the cell shows it. */
	currency?: string;
}

/** Reads a cell's text as the amount the cell shows; undefined where it shows none. `cells` is its row. */
export type AmountReader = (
	text: string,
	cells: Record<string, unknown>
) => ShownAmount | undefined;

/** Lists the kinds a cell can show whose values add up. */
const AMOUNTS: ReadonlySet<Kind> = new Set<Kind>([
	'number',
	'money',
	'percent',
	'bytes',
	'duration'
]);

/** Names the ways text writes an amount. */
type Writing = 'digits' | 'grouped' | 'percent' | 'span';

/** Reads a text that may write an amount, whatever the column is called; undefined for any other, most at their first character. */
function written(
	s: string,
	fieldOptions: FieldOptions | undefined
): [Writing, ShownAmount] | undefined {
	const c = s.charCodeAt(0);
	// A digit, a minus, or the P of an ISO duration.
	if (!((c >= 48 && c <= 57) || c === 45 || c === 80 || c === 112))
		return undefined;
	if (c < 80) {
		if (NUMERIC_STRING.test(s)) return ['digits', { n: Number(s) }];
		const percent = PERCENT_STRING.exec(s);
		if (percent) return ['percent', { n: Number(percent[1]), percent: true }];
		if (GROUPED_NUMBER.test(s)) {
			const n = localNumbers([s])?.[0];
			return n === undefined ? undefined : ['grouped', { n }];
		}
	}
	const span = parseDuration(s, true, { twoPart: fieldOptions?.sourceClock });
	return (
		span && [
			'span',
			{
				n: span.ms,
				span: true,
				...(span.calendar !== undefined && { calendar: true as const })
			}
		]
	);
}

/** Holds how many cells written one way must show as one kind before the column's others are taken to. */
const SAMPLE = 50;

/** Builds the reader of column `key`'s amounts written as text. */
export function shownAmounts(
	key: string,
	fieldOptions?: FieldOptions
): AmountReader {
	const seen: Partial<Record<Writing, { kind: Kind; count: number }>> = {};
	/** Gives the kind the cell shows as: asked of the cell itself, until enough written so agree. */
	const kindShown = (
		way: Writing,
		s: string,
		cells: Record<string, unknown>
	): Kind => {
		const alike = seen[way];
		if (alike && alike.count >= SAMPLE) return alike.kind;
		const { kind } = formatValue(key, s, cells, {}, fieldOptions);
		// Two kinds in one column: every cell is asked.
		if (!alike) seen[way] = { kind, count: 1 };
		else alike.count = alike.kind === kind ? alike.count + 1 : -Infinity;
		return kind;
	};
	const scaled = statesScale(keyWords(key));
	return (s, cells) => {
		const read = written(s, fieldOptions);
		// A value the options name (`{ "1": "Paid" }`) is a code.
		if (
			!read
			|| (fieldOptions?.values && Object.hasOwn(fieldOptions.values, s))
		)
			return undefined;
		const [way, amount] = read;
		const kind = kindShown(way, s, cells);
		if (way === 'span' ? kind !== 'duration' : !AMOUNTS.has(kind))
			return undefined;
		const currency =
			kind === 'money' && !scaled
				? currencyIn(key, cells, fieldOptions)
				: undefined;
		return currency ? { ...amount, currency } : amount;
	};
}
