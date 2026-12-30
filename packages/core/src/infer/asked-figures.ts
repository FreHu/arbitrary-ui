// Answers what a person asks of a column's figures where its cells don't make it plain: a limit typed the way the
// cells show one (`1h`, `€50`), and how many cells that begin with a number weren't read as one.
import type { FieldOptions } from './aui';
import type { ColumnKey, Row } from './shape';
import { holdsValue, sampleOf, type ColumnReads } from './table';
import { formatValue, type FormatOptions } from './values';
import { currencyIn } from './values/money';
import { numberInFile } from './values/multiplier';
import { readTypedNumber } from './values/typed-edit';
import { readTypedQuantity } from './values/typed-quantity';

/**
 * Reads a limit typed for a column: a plain number, or one with the unit, the currency or the percent sign its cells
 * show, as typing over a cell is read. Gives it in the numbers its figures count in; `scale` says what one stands for.
 */
export function readLimit(
	typed: string,
	rows: Row[],
	key: ColumnKey,
	{
		reads,
		options,
		scale
	}: Record<'options' | 'scale', FieldOptions | undefined> & {
		reads: ColumnReads;
	},
	format: FormatOptions
): number | undefined {
	const plain = readTypedNumber(typed, format.locale);
	if (plain !== undefined) return numberInFile(plain, scale);
	const { value, parent } = sampleOf(rows, key, reads) ?? {};
	const cells = parent as Row['cells'];
	const money =
		formatValue(key, value, cells, format, options).kind === 'money';
	const unit = reads.amounts?.unit;
	const beside = reads.units?.all;
	// Money, and texts, say their unit themselves, whatever the column is called.
	let own: FieldOptions | undefined;
	if (money)
		own = { format: 'money', currency: currencyIn(key, cells, options) };
	else if (beside) own = beside.options(undefined);
	else if (unit)
		own = { format: unit === 'ms' ? 'duration' : 'percent', sourceUnit: unit };
	if (!own && typeof value !== 'number') return undefined;
	const like = own
		? { key: money ? 'amount' : 'x', value: 1, options: own }
		: { key, value: value as number, parent, options };
	const n = readTypedQuantity(typed, { ...like, format });
	return n === undefined
		? undefined
		: numberInFile(Number(n), money ? scale : undefined);
}

/** Lists the texts that begin with a number and that `read` gives nothing for. */
export const cellsUnread = (
	rows: readonly Row[],
	column: string,
	read: (v: unknown) => number | undefined
) =>
	rows
		.map((r) => r.cells[column])
		.filter(
			(v): v is string =>
				typeof v === 'string'
				&& /^[^\p{L}\d]{0,3}\d/u.test(v)
				&& holdsValue(v)
				&& read(v) === undefined
		);
