// Writes a workbook's formulas as Excel shows them. Nothing here works one out.
import {
	columnLetter,
	letterIndex
} from '@arbitrary-ui/core/infer/column-letters';

/** Holds a formula whose result the file leaves out. */
export class Formula {
	/** Holds it as Excel shows it: `=B2*C2`. */
	readonly text: string;
	/** Holds it with its cells named from its own (relativeFormula). */
	readonly relative: string;

	constructor(text: string, row: number, column: number) {
		this.text = text;
		this.relative = relativeFormula(text, row, column);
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

/** Rewrites the references of a formula: `column` and `row` write one's, from its `$` and its name; undefined where it has none. */
function withReferences(
	formula: string,
	column: (fixed: string, letters: string) => string | undefined,
	row: (fixed: string, digits: string) => string | undefined,
	cell = (c: string, r: string) => c + r
): string {
	const joined = (
		a: string | undefined,
		b: string | undefined,
		join: (a: string, b: string) => string
	) => (a === undefined || b === undefined ? '#REF!' : join(a, b));
	const range = (a: string, b: string) => `${a}:${b}`;
	return formula.replace(PARTS, (whole, ...g: (string | undefined)[]) => {
		if (g[1] !== undefined)
			return joined(column(g[0]!, g[1]), column(g[2]!, g[3]!), range);
		if (g[5] !== undefined)
			return joined(row(g[4]!, g[5]), row(g[6]!, g[7]!), range);
		if (g[9] !== undefined)
			return joined(column(g[8]!, g[9]), row(g[10]!, g[11]!), cell);
		return whole;
	});
}

/**
 * Names the cells of a formula by where they are from its own, as Excel's R1C1 style does: `=B2*C2` in row 2 and
 * `=B3*C3` in row 3 are the same. `row` and `column` are its own cell's, from 0.
 */
export const relativeFormula = (formula: string, row: number, column: number) =>
	withReferences(
		formula,
		(fixed, letters) => {
			const at = letterIndex(letters);
			return fixed ? `C${at + 1}` : `C[${at - column}]`;
		},
		(fixed, digits) =>
			fixed ? `R${digits}` : `R[${Number(digits) - 1 - row}]`,
		(c, r) => r + c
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
	return withReferences(formula, column, row);
}

/** Writes a formula as Excel shows it: after `=`, a newer function without the prefix files give its name (`_xlfn.`). */
export const formulaText = (formula: string) =>
	`=${formula.replace(/("(?:[^"]|"")*")|_xl(?:fn|ws|pm|udf)\./g, (_, text?: string) => text ?? '')}`;
