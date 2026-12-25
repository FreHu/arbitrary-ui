// Changes a table's rows and columns in a document's text: a CSV file's, a markdown table's, or a
// block of CSV in a markdown file. As edit.ts changes one value: only the characters of the row or
// column change, written as the table writes its own (its delimiter, its line ends, a markdown
// table's pipes), and the text is read again to prove the table is what was asked for.
import type { Path } from './aui';
import { inFence, markdownWrite, type TextEdit } from './edit';
import {
	delimitedLayout,
	fieldIndex,
	headerNames,
	type LaidRow
} from './formats/csv';
import { delimitedField } from './formats/csv-field';
import {
	tableCells,
	type TextFormat,
	type TextRange,
	type TextReading
} from './locate';
import { markdownLayout } from './markdown';

/** Holds one replacement in a text, by where it goes. */
interface Change extends TextRange {
	by: string;
}

/** Makes the changes in `text`, and says what they span as one edit: from the first character changed to the last. */
function changed(text: string, changes: Change[]): TextEdit {
	if (!changes.length) return { refused: 'place' };
	let out = text;
	for (const c of [...changes].sort((a, b) => b.start - a.start))
		out = out.slice(0, c.start) + c.by + out.slice(c.end);
	let start = 0;
	const shorter = Math.min(text.length, out.length);
	while (start < shorter && text[start] === out[start]) start++;
	let tail = 0;
	while (
		tail < shorter - start
		&& text[text.length - 1 - tail] === out[out.length - 1 - tail]
	)
		tail++;
	return {
		text: out,
		range: { start, end: out.length - tail },
		was: text.slice(start, text.length - tail)
	};
}

/** Holds a table as the text lays it out: its columns' names, its rows and its header, each by its range. */
interface Laid {
	names: string[];
	rows: TextRange[];
	header: TextRange;
	/** Gives a line's cells: a CSV's fields, quotes included; a markdown table's between its pipes, trimmed. */
	cells(line: TextRange): TextRange[];
	/** Holds what separates a CSV's fields; unset for a markdown table. */
	delimiter?: string;
	/** Holds a markdown table's line under its header (`| --- | --- |`). */
	rule?: TextRange;
}

/** Finds the line of `text` that holds `at`, without its line break. */
function lineAt(text: string, at: number): TextRange {
	const start = text.lastIndexOf('\n', at - 1) + 1;
	let end = text.indexOf('\n', at);
	if (end < 0) end = text.length;
	if (text[end - 1] === '\r') end--;
	return { start, end };
}

/** Lays the table at `table` out; undefined where the text has no such table, or its format has none to change. */
function laid(
	text: string,
	table: Path,
	format: TextFormat,
	hasHeader?: boolean
): Laid | undefined {
	if (format === 'csv') {
		const l = delimitedLayout(text, {}, hasHeader);
		const under = l.table === undefined ? [] : [l.table];
		if (table.length !== under.length || table[0] !== under[0])
			return undefined;
		if (!l.header) return undefined;
		const { delimiter } = l;
		// Every line asked about is one of the layout's own: its fields, as the parser placed them.
		const laid = new Map<TextRange, LaidRow>(
			[...l.rows, l.header].map((line) => [line, line])
		);
		return {
			names: l.names,
			rows: l.rows,
			header: l.header,
			cells: (line) => laid.get(line)?.fields ?? [],
			delimiter
		};
	}
	if (format !== 'markdown') return undefined;
	if (table.length !== 3 || table[0] !== 'blocks' || table[2] !== 'rows')
		return undefined;
	const block = markdownLayout(text).blocks[Number(table[1])];
	if (!block?.rows || !block.columns) return undefined;
	const header = lineAt(text, block.range.start);
	const rule = lineAt(text, Math.min(text.length, header.end + 2));
	// A table inside a list or a quote starts its lines with their marks: not one to rewrite by line.
	if (!/^\s*\|?\s*:?-+/.test(text.slice(rule.start, rule.end)))
		return undefined;
	return {
		names: block.columns,
		rows: block.rows.map((r) => lineAt(text, r.start)),
		header,
		rule,
		cells: (line) => tableCells(text, line)
	};
}

/**
 * Lists the columns of the table at `table` as the text names them, where its rows and columns can be
 * changed: a CSV's, a markdown table's, a block of CSV in a markdown file. Undefined for anything else.
 */
export function tableColumns(
	text: string,
	table: Path,
	format: TextFormat,
	reading: TextReading = {}
): string[] | undefined {
	let names: string[] | undefined;
	// Asked as a change that changes nothing: the one way through a block's code to its table.
	onTable(text, table, format, reading, (_, l) => {
		names = l.names;
		return undefined;
	});
	return names;
}

/** Reads the line break the table's lines end with: the one after its header, else a line feed. */
const lineBreak = (text: string, l: Laid) =>
	/^\r?\n/.exec(text.slice(l.header.end))?.[0] ?? '\n';

/** Tells whether the table reads as `names` over `rows` rows, once changed. */
function reads(
	text: string,
	table: Path,
	format: TextFormat,
	names: readonly string[],
	rows: number,
	header?: boolean
): boolean {
	const l = laid(text, table, format, header);
	return (
		!!l
		&& l.rows.length === rows
		&& l.names.length === names.length
		&& l.names.every((n, i) => n === names[i])
	);
}

/**
 * Runs a change to the table at `table`: inside a markdown file's block of CSV, on the block's code as
 * a file of its own. `change` gives the changes and what the table then reads as; a table that reads
 * otherwise afterwards is refused, as editValue refuses a value that breaks its file.
 */
function onTable(
	text: string,
	table: Path,
	format: TextFormat,
	reading: TextReading,
	change: (
		text: string,
		l: Laid
	) =>
		| { changes: Change[]; names: readonly string[]; rows: number }
		| 'taken'
		| undefined
): TextEdit {
	// A block of CSV in a markdown file reads by its own lights, not the document's aui file.
	if (format === 'markdown' && table[0] === 'blocks' && table[2] === 'value')
		return inFence(text, Number(table[1]), (code, inner) =>
			onTable(code, table.slice(3), inner, {}, change)
		);
	if (format !== 'csv' && format !== 'markdown') return { refused: 'format' };
	const l = laid(text, table, format, reading.header);
	if (!l) return { refused: 'place' };
	const made = change(text, l);
	if (made === 'taken') return { refused: made };
	if (!made) return { refused: 'place' };
	const edit = changed(text, made.changes);
	if (edit.refused) return edit;
	return reads(edit.text, table, format, made.names, made.rows, reading.header)
		? edit
		: { refused: 'broke' };
}

/** Writes a row's cells as the table writes a row: a CSV's fields, a markdown table's between pipes. */
function rowText(l: Laid, cells: Readonly<Record<string, string>>): string {
	const values = l.names.map((n) => (Object.hasOwn(cells, n) ? cells[n] : ''));
	if (l.delimiter !== undefined) {
		const { delimiter } = l;
		return values.map((v) => delimitedField(v, delimiter)).join(delimiter);
	}
	return `| ${values.map((v) => markdownWrite(v)).join(' | ')} |`;
}

/**
 * Adds a row to the table at `table` (a CSV's: `[]`; a markdown table's: `['blocks', 2, 'rows']`),
 * holding `cells` by column, the rest empty: after row `after`, or as the last. A CSV's row needs a
 * value: a line of nothing but delimiters reads as no row.
 */
export function addRow(
	text: string,
	table: Path,
	cells: Readonly<Record<string, string>>,
	format: TextFormat,
	after?: number,
	reading: TextReading = {}
): TextEdit {
	return onTable(text, table, format, reading, (t, l) => {
		const at = after === undefined ? l.rows.at(-1) : l.rows[after];
		if (after !== undefined && !at) return undefined;
		const end = (at ?? l.rule ?? l.header).end;
		// A markdown table's row starts where its header does: inside nothing, at the line's start.
		const indent = /^[ \t]*/.exec(t.slice(l.header.start))![0];
		const line = (l.delimiter === undefined ? indent : '') + rowText(l, cells);
		return {
			changes: [{ start: end, end, by: lineBreak(t, l) + line }],
			names: l.names,
			rows: l.rows.length + 1
		};
	});
}

/** Removes the row at `row` (`[...table, 3]`) from its table: its line, with the line break before it. */
export function deleteRow(
	text: string,
	row: Path,
	format: TextFormat,
	reading: TextReading = {}
): TextEdit {
	const index = row.at(-1);
	if (typeof index !== 'number') return { refused: 'place' };
	return onTable(text, row.slice(0, -1), format, reading, (t, l) => {
		const at = l.rows[index];
		if (!at) return undefined;
		const before = t.lastIndexOf('\n', at.start - 1);
		const start = before >= 0 && t[before - 1] === '\r' ? before - 1 : before;
		return {
			changes: [{ start: Math.max(0, start), end: at.end, by: '' }],
			names: l.names,
			rows: l.rows.length - 1
		};
	});
}

/** Finds a column's place among the table's, by its name; -1 where it has none. */
const columnAt = (l: Laid, column: string) =>
	l.delimiter === undefined
		? l.names.indexOf(column)
		: fieldIndex(l.names, column);

/** Lists the table's lines that hold a cell per column: its header, a markdown table's rule, its rows. */
const lines = (l: Laid) => [l.header, ...(l.rule ? [l.rule] : []), ...l.rows];

/**
 * Adds a column named `name` to the table at `table`, after column `after` or as the last: its
 * heading, and an empty cell in each row that writes the columns before it. A name the table has is
 * refused, as two columns of one name read as one.
 */
export function addColumn(
	text: string,
	table: Path,
	name: string,
	format: TextFormat,
	after?: string,
	reading: TextReading = {}
): TextEdit {
	return onTable(text, table, format, reading, (t, l) => {
		const k = after === undefined ? l.names.length - 1 : columnAt(l, after);
		if (k < 0 || !name.trim()) return undefined;
		if (columnAt(l, name) >= 0) return 'taken';
		const changes: Change[] = [];
		for (const line of lines(l)) {
			const cells = l.cells(line);
			// A row that leaves this column and the ones after it out keeps doing so.
			if (cells.length <= k) continue;
			let value = '';
			if (line === l.header) value = name;
			else if (line === l.rule) value = '---';
			if (l.delimiter !== undefined) {
				const at = cells[k].end;
				changes.push({
					start: at,
					end: at,
					by: l.delimiter + delimitedField(value, l.delimiter)
				});
				continue;
			}
			// After the pipe that closes the cell; a last cell written without one gets it first.
			const close = t.indexOf('|', cells[k].end);
			const closed = close >= 0 && close < line.end;
			const at = closed ? close + 1 : line.end;
			const cell = ` ${markdownWrite(value)} |`;
			changes.push({ start: at, end: at, by: closed ? cell : ` |${cell}` });
		}
		const names = [...l.names];
		names.splice(k + 1, 0, headerNames([...l.names, name]).at(-1)!);
		return { changes, names, rows: l.rows.length };
	});
}

/** Removes the column named `column` from the table at `table`: its heading and its cell in every row. The last column of a table stays. */
export function deleteColumn(
	text: string,
	table: Path,
	column: string,
	format: TextFormat,
	reading: TextReading = {}
): TextEdit {
	return onTable(text, table, format, reading, (t, l) => {
		const k = columnAt(l, column);
		if (k < 0 || l.names.length < 2) return undefined;
		const changes: Change[] = [];
		for (const line of lines(l)) {
			const cells = l.cells(line);
			if (cells.length <= k) continue;
			if (l.delimiter !== undefined) {
				// With the delimiter before it, or for the first field the one after.
				changes.push(
					k > 0
						? { start: cells[k - 1].end, end: cells[k].end, by: '' }
						: {
								start: cells[0].start,
								end: cells[1]?.start ?? cells[0].end,
								by: ''
							}
				);
				continue;
			}
			// From the pipe that opens the cell up to the one that closes it, which then closes the cell before.
			const open = t.lastIndexOf('|', cells[k].start - 1);
			const close = t.indexOf('|', cells[k].end);
			const closed = close >= 0 && close < line.end;
			if (open < line.start && !closed) return undefined;
			changes.push(
				open >= line.start
					? { start: open, end: closed ? close : line.end, by: '' }
					: { start: cells[k].start, end: close + 1, by: '' }
			);
		}
		return {
			changes,
			names: l.names.filter((_, i) => i !== k),
			rows: l.rows.length
		};
	});
}

/** Renames the column named `column` to `to`: its heading alone. A name the table has is refused. */
export function renameColumn(
	text: string,
	table: Path,
	column: string,
	to: string,
	format: TextFormat,
	reading: TextReading = {}
): TextEdit {
	return onTable(text, table, format, reading, (t, l) => {
		const k = columnAt(l, column);
		const cell = k < 0 ? undefined : l.cells(l.header)[k];
		if (!cell || !to.trim()) return undefined;
		const taken = columnAt(l, to);
		if (taken >= 0 && taken !== k) return 'taken';
		const by =
			l.delimiter === undefined
				? markdownWrite(to)
				: delimitedField(to, l.delimiter);
		const names = [...l.names];
		names[k] = headerNames(names.map((n, i) => (i === k ? to : n)))[k];
		return {
			changes: [{ start: cell.start, end: cell.end, by }],
			names,
			rows: l.rows.length
		};
	});
}
