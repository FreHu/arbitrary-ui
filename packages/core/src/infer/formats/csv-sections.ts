import Papa from '../../vendor/papaparse/papaparse';
import type { AuiOptions, Path } from '../aui';
import { memoLong } from '../memo';
import {
	headerNames,
	laidRow,
	rowBounds,
	tableOptions,
	tableText,
	typedRows,
	walkRows,
	type LaidRow,
	type ReadOptions
} from './csv';

/**
 * Names what each line of a statement keyed by section is, in its second field: the header of the
 * section's table, a row of it, or a row of its totals.
 */
const KINDS = ['Header', 'Data', 'SubTotal', 'Total'] as const;
type Kind = (typeof KINDS)[number];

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
	const taken = new Map<string, number>();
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
			row: (cells, end) => {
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
					const n = (taken.get(section) ?? 0) + 1;
					taken.set(section, n);
					const head = cells.slice(2);
					table = {
						key: n > 1 ? `${section} ${n}` : section,
						names: headerNames(head),
						head,
						cells: { rows: [], subtotals: [], totals: [] },
						laid: { rows: [], subtotals: [], totals: [] }
					};
					tables.push(table);
					return;
				}
				if (!table || section !== title) return misfit();
				const part = PART[kind];
				table.cells[part].push(cells.slice(2));
				table.laid[part].push({ ...laid, fields: laid.fields.slice(2) });
			}
		}
	);
	return fits && taken.size >= 2 ? { delimiter, tables } : undefined;
});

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
 * at once, so a total reads as its rows do. Undefined for text that isn't one (sectionsOf).
 */
export function readSections(
	text: string,
	options: ReadOptions = {}
): { value: unknown; delimiter: string; options: AuiOptions } | undefined {
	const sections = sectionsOf(text);
	if (!sections) return undefined;
	const { delimiter } = sections;
	const tables: Record<string, Partial<Record<Part, unknown[]>>> = {};
	let stated: AuiOptions = {};
	for (const t of sections.tables) {
		const all = PARTS.flatMap((p) => t.cells[p]);
		const typed = typedRows(t.head, all, delimiter, options);
		const read: Partial<Record<Part, unknown[]>> = {};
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
		tables[t.key] = read;
	}
	return { value: { tables }, delimiter, options: stated };
}

/**
 * Finds the row a path names in a statement keyed by section (`tables`, title, part, index, …), with
 * its table's column names; undefined for a path to anything else.
 */
export function sectionRow(
	sections: Sections,
	path: Path
): { row: LaidRow; names: string[]; rest: Path } | undefined {
	const [tables, key, part, index, ...rest] = path;
	if (tables !== 'tables' || !(PARTS as readonly unknown[]).includes(part))
		return undefined;
	const table = sections.tables.find((t) => t.key === key);
	const row = table?.laid[part as Part][Number(index)];
	return row && table && { row, names: table.names, rest };
}

/** Finds the path of the row at `offset` in a statement keyed by section, up to its part; none outside every row. */
export function sectionPathAt(sections: Sections, offset: number): Path {
	for (const t of sections.tables)
		for (const p of PARTS) {
			const i = t.laid[p].findIndex(
				(r) => offset >= r.start && offset <= r.end
			);
			if (i >= 0) return ['tables', t.key, p, i];
		}
	return [];
}
