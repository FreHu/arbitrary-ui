// Scales a column's numbers as its `multiplier` option says: a column written in thousands shows, adds up
// and is filtered by the full amounts. Figures are worked out from the numbers as written, then scaled.
import type { FieldOptions } from '../aui';

/** Gives the `multiplier` option where it changes a number. */
export function multiplierOf(
	fieldOptions: FieldOptions | undefined
): number | undefined {
	const m = fieldOptions?.multiplier;
	return m !== undefined && Number.isFinite(m) && m !== 1 ? m : undefined;
}

/** Keeps the digits a double holds for certain: `1.1 * 1000` is 1100, not 1100.0000000000002. */
export const certain = (n: number) =>
	Number.isInteger(n) && Math.abs(n) < 1e15 ? n : Number(n.toPrecision(15));

/** Turns a number of a column, or a figure worked out from its numbers, into the one its cells show. */
export function shownNumber(
	n: number,
	fieldOptions: FieldOptions | undefined
): number {
	const m = multiplierOf(fieldOptions);
	return m === undefined ? n : certain(n * m);
}

/** Turns a number as a column's cells show it, typed as a filter's limit, into the one written in its data. */
export function writtenNumber(
	n: number,
	fieldOptions: FieldOptions | undefined
): number {
	const m = multiplierOf(fieldOptions);
	return m === undefined ? n : certain(n / m);
}
