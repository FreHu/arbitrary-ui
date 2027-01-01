import Papa from '../../vendor/papaparse/papaparse';
import type { AuiOptions, Path } from '../aui';
import type { TablePart } from '../table-parts';
import { memoLong } from '../memo';
import { lineCounter } from '../lines';
import type { UnreadColumn } from '../source-strings';
import {
	headerNames,
	numberTitles,
	quoteProblems,
	widenedHead,
	type CsvProblems,
	type LongRow,
	type MarkedRow,
	type QuoteMark,
	laidRow,
	rowBounds,
	tableOptions,
	tableText,
	typedRows,
	unreadColumns,
	valueOptionsOf,
	walkRows,
	type LaidRow,
	type ReadOptions
} from './csv';
import { setOwn } from '../record';

/**
 * Names what each line of a statement keyed by section is, in its second field: the header of the
 * section's table, a row of it, or a row of its totals.
 */
const KINDS = ['Header', 'Data', 'SubTotal', 'Total'] as const;
type Kind = (typeof KINDS)[number];

/** Counts the fields before a line's own: its section and its kind. */
const KEY_FIELDS = 2;

/** Names the parts of a section's table, as the reading keys them: its rows, then its totals. */
export const PARTS = ['rows', 'subtotals', 'totals'] as const;
export type Part = (typeof PARTS)[number];
const PART: Record<Exclude<Kind, 'Header'>, Part> = {
	Data: 'rows',
	SubTotal: 'subtotals',
	Total: 'totals'
};

/** Holds one table of a statement keyed by section: its header and each part's rows, past the two key fields. */
export interface SectionTable {
	/** Names the table by its section's title; a title written again is numbered: `Trades 2`. */
	key: string;
	names: string[];
	head: string[];
	cells: Record<Part, string[][]>;
	/** Says where each row of each part is in the text, its fields past the two key fields. */
	laid: Record<Part, LaidRow[]>;
	/** Says where the header's line is, its two key fields included. */
	header: { start: number; end: number };
	/** Counts the header's fields as written: `head` is widened to the widest row (widenedHead). */
	width: number;
	/** Lists the rows read past a quote out of place, the quote's place counted in the whole text. */
	marked: { part: Part; row: number; mark: QuoteMark }[];
}

export interface Sections {
	delimiter: string;
	tables: SectionTable[];
}

/** Tells whether a line's second field says what it is (KINDS). */
const isKind = (s: string | undefined): s is Kind =>
	(KINDS as readonly string[]).includes(s ?? '');

/**
 * Finds the tables of a statement keyed by section, as Interactive Brokers writes its activity
 * statements: the section's title in the first field of each line and the line's kind in the second
 * (`Trades,Header,…`, `Trades,Data,…`, `Trades,Total,…`). Read as one table, every section's rows
 * would sit under the first one's header.
 *
 * A statement when its first line is a header, every line names a kind and the section it is in,
 * each section starts with its header, and there are two sections at least. Undefined otherwise: then
 * the text reads as one table.
 */
export const sectionsOf = memoLong((text: string): Sections | undefined => {
	const { input, skipped, sep } = tableText(text);
	if (!startsAsSections(input, sep)) return undefined;
	const { trimmed, started } = rowBounds(text);
	const tables: SectionTable[] = [];
	const titles: string[] = [];
	let table: SectionTable | undefined;
	let title = '';
	let previous = skipped;
	let fits = true;
	// Stops the walk at a line no statement writes: the text reads as one table.
	const misfit = () => {
		fits = false;
		return true;
	};
	const delimiter = walkRows(
		input,
		{ delimiter: sep, skipEmptyLines: 'greedy' },
		{
			row: (cells, end, mark) => {
				const at = end + skipped;
				const [section, kind] = cells;
				const laid = laidRow(
					started(previous),
					trimmed(at),
					cells.ranges,
					skipped
				);
				previous = at;
				if (!section?.trim() || !isKind(kind)) return misfit();
				if (kind === 'Header') {
					title = section;
					titles.push(section);
					const head = cells.slice(2);
					table = {
						key: section,
						names: headerNames(head),
						head,
						cells: { rows: [], subtotals: [], totals: [] },
						laid: { rows: [], subtotals: [], totals: [] },
						header: { start: laid.start, end: laid.end },
						width: head.length,
						marked: []
					};
					tables.push(table);
					return;
				}
				if (!table || section !== title) return misfit();
				// A data row whose first field is `Total` is the section's total, as Interactive
				// Brokers writes it beside the `Total` kind.
				const lead = kind === 'Data' ? cells[2]?.trim() : undefined;
				const part =
					lead === 'Total' || lead === 'SubTotal' ? PART[lead] : PART[kind];
				if (mark)
					table.marked.push({
						part,
						row: table.cells[part].length,
						mark: { ...mark, quote: mark.quote + skipped }
					});
				table.cells[part].push(cells.slice(2));
				table.laid[part].push({ ...laid, fields: laid.fields.slice(2) });
			}
		}
	);
	if (!fits || new Set(titles).size < 2) return undefined;
	const keys = numberTitles(titles);
	for (const [i, t] of tables.entries()) {
		t.key = keys[i];
		t.head = widenedHead(
			t.head,
			PARTS.flatMap((p) => t.cells[p])
		);
		t.names = headerNames(t.head);
	}
	return { delimiter, tables };
});

/** Finds what is out of place in the lines of a statement's tables, by the lines of the whole `text`. */
function problemsIn(text: string, { tables }: Sections): CsvProblems {
	const marked: MarkedRow[] = [];
	const long: (Omit<LongRow, 'line'> & { start: number })[] = [];
	for (const t of tables) {
		const names = fieldNames(t);
		const at = (part: Part, row: number): Path =>
			names ? ['tables', t.key, names[row]] : ['tables', t.key, part, row];
		for (const { part, row, mark } of t.marked)
			marked.push({ path: at(part, row), mark });
		for (const part of PARTS)
			t.cells[part].forEach((cells, row) => {
				if (cells.length > t.width)
					long.push({
						row,
						fields: cells.length + KEY_FIELDS,
						path: at(part, row),
						start: t.laid[part][row].start
					});
			});
	}
	// By line: a table's totals may stand between its rows.
	const lines = lineCounter(text);
	const longRows = long
		.sort((a, b) => a.start - b.start)
		.map(({ start, ...row }) => {
			lines.count(start);
			return { ...row, line: lines.line };
		});
	return {
		...quoteProblems(text, marked),
		...(longRows.length && { longRows })
	};
}

/** Tells, from the first rows alone, whether the text may be a statement keyed by section (sectionsOf). */
function startsAsSections(input: string, sep?: string): boolean {
	const rows = Papa.parse<string[]>(input.slice(0, 64_000), {
		delimiter: sep,
		preview: 50,
		skipEmptyLines: 'greedy'
	}).data;
	return (
		rows[0]?.[1] === 'Header'
		&& rows.every((r) => r.length >= 3 && !!r[0].trim() && isKind(r[1]))
	);
}

/**
 * Reads a statement keyed by section as its tables, each under its title: `{ tables: { Trades: {
 * rows, subtotals, totals } } }`, a part with no rows left out. Each column reads over all its parts
 * at once, so a total reads as its rows do. A section of names and values (`Statement`) reads as one
 * record. Undefined for text that isn't one (sectionsOf).
 */
export function readSections(
	text: string,
	options: ReadOptions = {}
):
	| {
			value: unknown;
			delimiter: string;
			options: AuiOptions;
			tables: TablePart[];
			/** Lists the columns with cells that don't read as the file is stated to write them. */
			unread: UnreadColumn[];
			/** Holds what in the lines is out of place; none, no field. */
			problems?: CsvProblems;
	  }
	| undefined {
	const sections = sectionsOf(text);
	if (!sections) return undefined;
	const { delimiter } = sections;
	const tables: Record<string, unknown> = {};
	const parts: TablePart[] = [];
	const unread: UnreadColumn[] = [];
	let stated: AuiOptions = {};
	for (const t of sections.tables) {
		const names = fieldNames(t);
		if (names) {
			// One value under each name, read as a column's would be: no column to pack lists in.
			const read = typedRows(
				names,
				[t.cells.rows.map((r) => r[1] ?? '')],
				delimiter,
				{
					...options,
					lists: undefined,
					emptyText: () => true,
					at: [...(options.at ?? []), 'tables', t.key],
					pathOf: (name) => [name]
				}
			);
			setOwn(tables, t.key, read.rows[0]);
			const said = valueOptionsOf(read, (name) => ['tables', t.key, name]);
			stated = { ...stated, ...said.options };
			unread.push(...said.unread);
			parts.push({ at: ['tables', t.key], size: names.length });
			continue;
		}
		const all = PARTS.flatMap((p) => t.cells[p]);
		const typed = typedRows(t.head, all, delimiter, {
			...options,
			at: [...(options.at ?? []), 'tables', t.key, 'rows']
		});
		const read: Partial<Record<Part, unknown[]>> = {};
		// All its parts read together: a row counted among them all is placed in its own.
		for (const u of unreadColumns([], typed)) {
			let index = Number(u.path[0]);
			const part = PARTS.find((p) => {
				const n = t.cells[p].length;
				if (index < n) return true;
				index -= n;
				return false;
			});
			if (part)
				unread.push({
					...u,
					path: ['tables', t.key, part, index, ...u.path.slice(1)]
				});
		}
		let from = 0;
		for (const p of PARTS) {
			const n = t.cells[p].length;
			if (p === 'rows' || n) read[p] = typed.rows.slice(from, from + n);
			if (n || p === 'rows')
				stated = {
					...stated,
					...tableOptions(['tables', t.key, p], typed, () => true)
				};
			from += n;
		}
		setOwn(tables, t.key, read);
		parts.push({
			at: ['tables', t.key],
			rows: ['tables', t.key, 'rows'],
			...(t.cells.totals.length && { totals: ['tables', t.key, 'totals'] }),
			size: t.cells.rows.length
		});
	}
	const problems = problemsIn(text, sections);
	return {
		value: { tables },
		delimiter,
		options: stated,
		tables: parts,
		unread,
		...(Object.keys(problems).length && { problems })
	};
}

/**
 * Finds the row a path names in a statement keyed by section (`tables`, title, part, index, …), with
 * its table's column names; undefined for a path to anything else.
 */
export function sectionRow(
	sections: Sections,
	path: Path
): { row: LaidRow; names: string[]; rest: Path; record?: true } | undefined {
	const [tables, key, part, index, ...rest] = path;
	if (tables !== 'tables') return undefined;
	const table = sections.tables.find((t) => t.key === key);
	if (!table) return undefined;
	// A section of names and values: the value's field of the name's row.
	const names = fieldNames(table);
	if (names) {
		const row = table.laid.rows[names.indexOf(String(part))];
		return (
			row && {
				row,
				names: table.names,
				rest: index === undefined ? [FIELD_VALUE] : [],
				record: true
			}
		);
	}
	if (!(PARTS as readonly unknown[]).includes(part)) return undefined;
	const row = table.laid[part as Part][Number(index)];
	return row && { row, names: table.names, rest };
}

/**
 * Finds the path of what is at `offset` in a statement keyed by section: a row, up to its part, or a
 * name's value in a section of names and values; none outside every row.
 */
export function sectionPathAt(sections: Sections, offset: number): Path {
	const holds = (r: LaidRow) => offset >= r.start && offset <= r.end;
	for (const t of sections.tables) {
		const names = fieldNames(t);
		if (names) {
			const i = t.laid.rows.findIndex(holds);
			if (i >= 0) return ['tables', t.key, names[i]];
			continue;
		}
		for (const p of PARTS) {
			const i = t.laid[p].findIndex(holds);
			if (i >= 0) return ['tables', t.key, p, i];
		}
	}
	return [];
}

/** Names the column of values in a section of names and values (fieldNames). */
const FIELD_VALUE = 'Field Value';

/**
 * Names the values of a section of names and values, as Interactive Brokers writes its `Statement`
 * and `Account Information` (a header of `Field Name`, `Field Value`): the names numbered where one
 * is written twice. Undefined for any other section, and for one with totals.
 */
export function fieldNames(table: SectionTable): string[] | undefined {
	const [name, value, ...more] = table.head.map((h) => h.trim());
	if (name !== 'Field Name' || value !== FIELD_VALUE || more.length)
		return undefined;
	if (table.cells.subtotals.length || table.cells.totals.length)
		return undefined;
	return headerNames(table.cells.rows.map((r) => r[0] ?? ''));
}
