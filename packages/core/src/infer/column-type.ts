// Says what a column holds: amounts, dates or anything else, and what reads its cells as they show. It is settled
// once, from all the rows and the column's options, so a total, a filter, a chart and `report` are handed one answer.
import type { FieldOptions } from './aui';
import { isEmpty } from './guards';
import type { ColumnKey, Row } from './shape';
import { textsOf } from './shown-amounts';
import {
	columnKind,
	columnReads,
	type ColumnKind,
	type ColumnReads
} from './table';
import { formatValue, type FormatOptions } from './values';

export interface ColumnType {
	/** Says what its totals can be (aggregatesFor). */
	kind: ColumnKind;
	/**
	 * Says most of its filled cells are dates, so it groups by period. One date among notes has a latest one, but
	 * the notes would be a single group without a date.
	 */
	dated: boolean;
	/** Reads its cells for the figures over it. */
	reads: ColumnReads;
}

/** Holds how many cells are asked what they show as, spread over all the rows. */
const ASKED = 100;

/** Finds what most of a column's filled cells `is` holds for show as. */
function shownKind(
	rows: readonly Row[],
	c: ColumnKey,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	is: (v: unknown) => boolean
): ColumnKind {
	const filled = rows.filter((r) => is(r.cells[c]));
	const step = Math.max(1, Math.floor(filled.length / ASKED));
	const counts = new Map<ColumnKind, number>();
	for (let i = 0; i < filled.length; i += step) {
		const { cells } = filled[i];
		const { kind } = formatValue(c, cells[c], cells, format, fieldOptions);
		// A word for a missing value says nothing of the others.
		if (kind === 'null') continue;
		const shown = columnKind(kind);
		counts.set(shown, (counts.get(shown) ?? 0) + 1);
	}
	let most: ColumnKind = 'other';
	for (const [kind, n] of counts) if (n > (counts.get(most) ?? 0)) most = kind;
	return most;
}

/** Works out the type of a column, by the options it shows with (settledOptions). */
export function columnType(
	rows: readonly Row[],
	c: ColumnKey,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): ColumnType {
	const stated = columnKind(fieldOptions?.format);
	const shown =
		stated === 'other'
			? shownKind(rows, c, format, fieldOptions, (v) => !isEmpty(v))
			: stated;
	if (fieldOptions?.format)
		return {
			kind: shown,
			dated: shown === 'date',
			reads: columnReads(rows, c, fieldOptions, shown === 'date')
		};
	const { counts, filled } = textsOf(rows, c, fieldOptions);
	// Numbers under a name such as `createdAt` are moments.
	const moments =
		counts.dates
		&& counts.numbers
		&& shownKind(rows, c, format, fieldOptions, (v) => typeof v === 'number')
			=== 'date'
			? counts.numbers
			: 0;
	const { numbers, objects, digits, grouped, percent, span } = counts;
	const others =
		numbers - moments + objects + digits + grouped + percent + span;
	const dates = counts.dates
		? counts.dates + moments > others
		: shown === 'date';
	const reads = columnReads(rows, c, fieldOptions, dates);
	const dated = dates && (counts.dates + moments) * 2 > filled;
	if (dates) return { kind: 'date', dated: dated || !counts.dates, reads };
	if (reads.amounts?.amounts) return { kind: 'measure', dated, reads };
	return { kind: shown === 'date' ? 'other' : shown, dated, reads };
}
