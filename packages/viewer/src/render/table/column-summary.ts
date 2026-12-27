import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import { momentWriter } from '@arbitrary-ui/core/infer/values/dates';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { summarize } from '@arbitrary-ui/core/infer/summary';
import {
	valueText,
	type ColumnKind,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';

/**
 * Lists the summary's columns: which column, how many values, how many empty, how many different, then
 * where the values lie and how far they spread, as pandas' describe() and DuckDB's SUMMARIZE give them.
 */
export const SUMMARY_COLUMNS = [
	'column',
	'count',
	'empty',
	'distinct',
	'mean',
	'stdev',
	'min',
	'q1',
	'median',
	'q3',
	'max'
].map(columnKey);

/** Sums up a column's values by their kind: amounts, or dates by their moment; other kinds give none. */
function summaryOf(
	values: unknown[],
	kind: ColumnKind,
	{ dates, amounts }: ColumnReads
) {
	if (dates) return summarize(values, (v) => dates(v)?.ms);
	if (kind === 'measure') return summarize(values, amounts?.read ?? amountIn);
	return undefined;
}

/** Lists the summary's figures a column's values give: written as shown in that column. */
const FIGURES = ['mean', 'stdev', 'min', 'q1', 'median', 'q3', 'max'] as const;

/**
 * Sums up each column of `rows` in a row of its own: the summary of every column. Counts stay numbers,
 * so they sort and add up. The figures are written as each column writes its values (`text`): one
 * row's mean is a price, the next one's a duration, so a column of them can't be one kind. Dates give
 * their earliest, quartiles, median and latest, as moments; an average or a deviation of moments isn't
 * a date. Other columns give their counts alone. A column of amounts in several currencies gives a
 * row per currency: amounts in different currencies don't average or rank together.
 */
export function columnSummaryRows(o: {
	rows: Row[];
	columns: readonly ColumnKey[];
	labelOf: (c: ColumnKey) => string;
	kindOf: (c: ColumnKey) => ColumnKind;
	/** Gives what reads a column's cells as they show. */
	readsOf: (c: ColumnKey) => ColumnReads;
	/** Writes a figure as column `c` writes its values over `rows`: an amount, or a moment written as its values are. */
	text: (c: ColumnKey, v: number | string, rows: Row[]) => string;
	/** Splits a column's rows by currency, where they are amounts in several; else gives none. */
	currencies: (c: ColumnKey) => { currency: string; rows: Row[] }[] | undefined;
	/** Names a column's row for one currency. */
	labelIn: (c: ColumnKey, currency: string) => string;
}): Row[] {
	return o.columns.flatMap((c) => {
		const parts = o.currencies(c);
		if (!parts) return [summaryRow(o, c, o.labelOf(c), o.rows, String(c))];
		return parts.map((p) =>
			summaryRow(
				o,
				c,
				p.currency ? o.labelIn(c, p.currency) : o.labelOf(c),
				p.rows,
				`${c}\u0000${p.currency}`
			)
		);
	});
}

/** Sums up column `c` over `rows` in one row of the summary, headed `label`. */
function summaryRow(
	o: Parameters<typeof columnSummaryRows>[0],
	c: ColumnKey,
	label: string,
	rows: Row[],
	key: string
): Row {
	const values = rows.map((r) => r.cells[c]);
	const filled = values.filter((v) => !isEmpty(v));
	const cells: Record<string, unknown> = {
		column: label,
		count: filled.length,
		empty: values.length - filled.length,
		distinct: new Set(filled.map(valueText)).size
	};
	const reads = o.readsOf(c);
	const { dates } = reads;
	const s = summaryOf(values, o.kindOf(c), reads);
	if (s) {
		const written = dates && momentWriter(filled, dates);
		const figures = {
			mean: s.mean,
			stdev: s.stdev,
			min: s.min,
			q1: s.q1,
			median: s.median,
			q3: s.q3,
			max: s.max
		};
		for (const f of FIGURES) {
			const v = figures[f];
			if (v === undefined || (dates && (f === 'mean' || f === 'stdev')))
				continue;
			cells[f] = written
				? o.text(c, written(v), rows)
				: // A computed figure keeps one decimal more than the values have (summarize).
					o.text(c, Number(v.toFixed(s.decimals)), rows);
		}
	}
	return { key, cells };
}
