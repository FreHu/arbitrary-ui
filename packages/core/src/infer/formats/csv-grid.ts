// Reads a file named as CSV that is no table as its grid: each row's cells where they are written.
import type { Path } from '../aui';
import { columnLetter, GRID_ROW, letterIndex } from '../column-letters';
import { BOOLEAN, NUMBER } from '../guards';
import { memoLong } from '../memo';
import { cellNumbers, separatorsIn, type Separators } from '../values/numerals';
import { blocksOf } from './csv-blocks';
import { bracketedOf } from './csv-bracketed';
import { sectionsOf } from './csv-sections';
import {
	delimiterOf,
	laidRow,
	partedBy,
	readsAsDelimitedFile,
	rowBounds,
	walkRows,
	type LaidRow
} from './csv';

/** Holds a file read as its grid: a record per row, where each row is, and the delimiter. */
export interface Grid {
	records: Record<string, unknown>[];
	/** Lists the columns in order: the line number, then the letters. */
	columns: string[];
	rows: LaidRow[];
	delimiter: string;
}

/**
 * Tells whether a file named as CSV reads as its grid: not as one table (readsAsDelimitedFile), nor
 * as a statement keyed by section, `[Name]` sections or tables one after another.
 */
export const readsAsGrid = (text: string) =>
	!readsAsDelimitedFile(text)
	&& !sectionsOf(text)
	&& !bracketedOf(text)
	&& !blocksOf(text);

/**
 * Reads a file named as CSV that is no table as its grid, as a sheet that isn't one table shows: a
 * record per row, its line number under `Row` and its cells under their column letters (`A`, `B`…),
 * blank lines kept so the numbers stay the file's. A cell written as a number is one, any other its
 * text: a grid's column mixes headings, labels and amounts, so no column reads as a whole.
 */
export const gridOf = memoLong((text: string): Grid => {
	const { trimmed, started } = rowBounds(text);
	const bom = text.startsWith('\uFEFF') ? 1 : 0;
	const input = text.slice(bom);
	const delimiter = delimiterOf(input);
	const rows: LaidRow[] = [];
	const cells: string[][] = [];
	// Where each row starts before any blank line is skipped: a blank row's own line.
	const starts: number[] = [];
	let previous = bom;
	walkRows(
		input,
		{ delimiter },
		{
			row: (row, end) => {
				const at = end + bom;
				starts.push(previous);
				rows.push(laidRow(started(previous), trimmed(at), row.ranges, bom));
				cells.push(row);
				previous = at;
			}
		}
	);
	// The blank rows at the end are no lines of the file's.
	while (cells.length && cells.at(-1)!.every((c) => !c.trim())) {
		cells.pop();
		rows.pop();
		starts.pop();
	}
	const width = cells.reduce((w, row) => Math.max(w, row.length), 0);
	const letters = Array.from({ length: width }, (_, i) => columnLetter(i));
	const lines = lineNumbers(text, starts);
	// Each cell by itself: a grid's columns hold anything.
	let separators: Separators | undefined;
	const parted = partedBy(delimiter);
	const marks = () =>
		(separators ??= separatorsIn(
			cells.flatMap((row) => row.map((c) => [c.trim()])),
			parted
		));
	const local = (cell: string) =>
		cellNumbers([cell], marks, parted)?.numbers?.[0];
	const records = cells.map((row, i) => {
		const record: Record<string, unknown> = { [GRID_ROW]: lines[i] };
		row.forEach((cell, c) => {
			const t = cell.trim();
			if (t) record[letters[c]] = cellValue(t, cell, local);
		});
		return record;
	});
	return { records, columns: [GRID_ROW, ...letters], rows, delimiter };
});

/** Reads one cell: a number as one (`local` reads one written with a comma), `true` and `false` as such, else its text as written. */
function cellValue(
	trimmed: string,
	written: string,
	local: (cell: string) => number | undefined
) {
	if (NUMBER.test(trimmed)) return Number(trimmed);
	// One in groups stays as written: a grid's column has no type to say what it is.
	if (/^-?\d+,\d+$/.test(trimmed)) return local(trimmed) ?? written;
	if (BOOLEAN.test(trimmed)) return trimmed.toLowerCase() === 'true';
	return written;
}

/** Numbers the line each row starts on, from 1, counting the text once. */
function lineNumbers(text: string, starts: number[]): number[] {
	const out: number[] = [];
	let line = 1;
	let at = 0;
	for (const start of starts) {
		for (; at < start; at++) {
			const ch = text.charCodeAt(at);
			// `\r\n` is one break, a lone `\r` one too.
			if (ch === 10 || (ch === 13 && text.charCodeAt(at + 1) !== 10)) line++;
		}
		out.push(line);
	}
	return out;
}

/** Finds the row or the cell a grid's path names, with whether the value alone is there. */
export function gridPlace(
	grid: Grid,
	path: Path
): { range: { start: number; end: number }; exact: boolean } | undefined {
	const row = grid.rows[Number(path[0])];
	if (!row || path.length > 2) return undefined;
	if (path.length === 1) return { range: row, exact: true };
	const field = row.fields[letterIndex(String(path[1]))];
	return field ? { range: field, exact: true } : undefined;
}

/** Finds the path of the row and cell at `offset` in a grid; none outside every row. */
export function gridPathAt(grid: Grid, offset: number): Path {
	const i = grid.rows.findIndex((r) => offset >= r.start && offset <= r.end);
	if (i < 0) return [];
	const c = grid.rows[i].fields.findIndex(
		(f) => offset >= f.start && offset <= f.end
	);
	return c < 0 ? [i] : [i, columnLetter(c)];
}
