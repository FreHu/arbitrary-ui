// Writes a workbook's formulas as Excel shows them. Nothing here works one out.
import {
	columnLetter,
	letterIndex
} from '@arbitrary-ui/core/infer/column-letters';

/** Holds the text of a formula whose result the file leaves out. */
export class Formula {
	readonly text: string;

	constructor(text: string) {
		this.text = text;
	}
}

/** Bounds a sheet: Excel's last cell is XFD1048576. */
const COLUMNS = 16_384;
const ROWS = 1_048_576;

/** Matches a text, a sheet's quoted name and a table's columns in brackets, which name no cell however they read. */
const QUOTED = /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[(?:[^[\]]|\[[^[\]]*\])*\]/;

const COLUMN = /(\$?)([A-Z]{1,3})/;
const ROW = /(\$?)(\d{1,7})/;

/** Matches what may stand in a formula, references in groups: whole columns, whole rows, a cell. */
const PARTS = new RegExp(
	`${QUOTED.source}|(?<![\\w.$\\\\])(?:`
		+ `${COLUMN.source}:${COLUMN.source}|${ROW.source}:${ROW.source}|${COLUMN.source}${ROW.source}`
		+ ')(?![\\w(.!])',
	'g'
);

/**
 * Moves a formula's references as filling it down `rows` and across `columns` does, those after a `$` aside. A file
 * may write a formula many cells share once, for the first of them (ECMA-376 Part 1, §18.3.1.40).
 */
export function shiftedFormula(
	formula: string,
	rows: number,
	columns: number
): string {
	const column = (fixed: string, letters: string) => {
		if (fixed) return fixed + letters;
		const at = letterIndex(letters) + columns;
		return at < 0 || at >= COLUMNS ? undefined : columnLetter(at);
	};
	const row = (fixed: string, digits: string) => {
		if (fixed) return fixed + digits;
		const at = Number(digits) + rows;
		return at < 1 || at > ROWS ? undefined : String(at);
	};
	const joined = (
		a: string | undefined,
		between: string,
		b: string | undefined
	) => (a === undefined || b === undefined ? '#REF!' : a + between + b);
	return formula.replace(PARTS, (whole, ...g: (string | undefined)[]) => {
		if (g[1] !== undefined)
			return joined(column(g[0]!, g[1]), ':', column(g[2]!, g[3]!));
		if (g[5] !== undefined)
			return joined(row(g[4]!, g[5]), ':', row(g[6]!, g[7]!));
		if (g[9] !== undefined)
			return joined(column(g[8]!, g[9]), '', row(g[10]!, g[11]!));
		return whole;
	});
}

/** Writes a formula as Excel shows it: after `=`, a newer function without the prefix files give its name (`_xlfn.`). */
export const formulaText = (formula: string) =>
	`=${formula.replace(/("(?:[^"]|"")*")|_xl(?:fn|ws|pm|udf)\./g, (_, text?: string) => text ?? '')}`;
