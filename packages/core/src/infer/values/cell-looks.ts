// Remembers how single cells show where their file formats each cell, not each column, as a workbook does: 6.7%
// above 79,195 million in one column. The data stays plain values, so a query, a formula and a copy get 0.067.
// The file states its looks as an option of the sheet (`cellLooks`), which travels with the options to every
// host and exported page. Before anything formats, placeCellLooks (place-cell-looks.ts) hangs them on the rows themselves, kept by
// the object holding the values and carried to its copies as written digits are (written-digits.ts).
import type { FieldOptions } from '../aui-options';

/** Holds what a number format says that no option of the aui file does. Set by the reader of a file, never written in one. */
export interface NumberLook {
	/** Leaves out the separator of thousands: always, or only in whole numbers of four digits, as a year is. */
	ungrouped?: 'always' | 'short';
	/** Fills a whole number with zeros from the left to this many digits: a postcode. */
	digits?: number;
	/** Shows the number times this, the value itself unchanged: `#,##0,,` shows millions. */
	times?: number;
	/** Writes this before and after the number, as the format has it: ` bps`. */
	before?: string;
	after?: string;
	/** Writes a length of time as a clock that runs on past a day: `37:30` under `[h]:mm`, in the units named. */
	clock?: 'h:mm' | 'h:mm:ss' | 'm:ss' | 's';
	/** Says the sender hid the row or column the cell is in; `said`, that the cell names it and says so in words. */
	hidden?: true | 'said';
}

/** Holds how one cell shows: its options, over its column's. */
export type CellLook = Pick<
	FieldOptions,
	'format' | 'currency' | 'decimals' | 'sourceUnit' | 'dateFormat' | 'look'
>;

/** Lists the looks of a sheet's cells, compactly: most rows repeat another's. */
export interface CellLooks {
	looks: CellLook[];
	/** Gives the look of each cell of a row that has one, by column: its place in `looks`. */
	patterns: Record<string, number>[];
	/** Lists the rows from the first, as runs: the place of their pattern, -1 for none, and how many follow alike. */
	rows: [pattern: number, count: number][];
	/** Holds the options the file states for whole columns: where a column shows by others, its reader chose them. */
	columns?: Record<string, CellLook>;
}

/** Holds a row's looks, shared by every row alike. */
export interface RowLooks {
	cells: ReadonlyMap<string, CellLook>;
	columns: Record<string, CellLook> | undefined;
}

const LOOKS = new WeakMap<object, RowLooks>();
let placed = false;

/** Tells whether any cell has a look of its own: formatting can skip looking when none has. */
export const anyCellLooks = () => placed;

/** Works out the looks of each pattern, shared by its rows. */
export const rowLooks = ({ looks, patterns, columns }: CellLooks): RowLooks[] =>
	patterns.map((p) => ({
		cells: new Map(Object.entries(p).map(([column, i]) => [column, looks[i]])),
		columns
	}));

/** Hangs looks on a row. */
export function hangLooks(row: object, looks: RowLooks) {
	placed = true;
	LOOKS.set(row, looks);
}

/**
 * Lists the looks of rows taken out of their sheet, as a query finds some: a list of its own, which none of the
 * sheet's options reach. A cell that shows as its column does takes the column's look. Undefined where none has one.
 */
export function looksOfRows(rows: readonly unknown[]): CellLooks | undefined {
	if (!placed) return undefined;
	const looks: CellLook[] = [];
	const patterns: CellLooks['patterns'] = [];
	const known = new Map<RowLooks | undefined, number>([[undefined, -1]]);
	const list: CellLooks['rows'] = [];
	for (const row of rows) {
		const own =
			typeof row === 'object' && row !== null ? LOOKS.get(row) : undefined;
		let pattern = known.get(own);
		if (pattern === undefined) {
			const cells = { ...own!.columns, ...Object.fromEntries(own!.cells) };
			pattern =
				patterns.push(
					Object.fromEntries(
						Object.entries(cells).map(([c, look]) => [c, looks.push(look) - 1])
					)
				) - 1;
			known.set(own, pattern);
		}
		list.push([pattern, 1]);
	}
	return looks.length ? { looks, patterns, rows: list } : undefined;
}

/** Carries the looks of `from`'s cells to `to`, a copy of it. */
export function keepCellLooks(from: object, to: object) {
	const looks = placed ? LOOKS.get(from) : undefined;
	if (looks) LOOKS.set(to, looks);
}

/** Lists the options a look sets. */
const SET = [
	'format',
	'currency',
	'decimals',
	'sourceUnit',
	'dateFormat'
] as const satisfies readonly (keyof CellLook)[];

/** Tells whether a column shows by what its file states, no option of a reader's or a schema's over it. */
function asStated(
	fieldOptions: FieldOptions | undefined,
	stated: CellLook | undefined
): boolean {
	return (
		fieldOptions?.multiplier === undefined
		&& SET.every((o) => fieldOptions?.[o] === stated?.[o])
	);
}

/** Gives the look of the cell `holder[key]`, where it has one of its own and its column shows by no reader's options. */
export function cellLook(
	holder: unknown,
	key: string,
	fieldOptions: FieldOptions | undefined
): CellLook | undefined {
	if (!placed || typeof holder !== 'object' || holder === null)
		return undefined;
	const row = LOOKS.get(holder);
	const own = row?.cells.get(key);
	if (!own) return undefined;
	if (asStated(fieldOptions, row!.columns?.[key])) return own;
	// What a reader chose shows, in a cell its sender hid too.
	return own.look?.hidden ? { look: { hidden: true } } : undefined;
}

/** Lays a cell's own look over its column's options, which say nothing of how it shows then. */
export const withLook = (
	fieldOptions: FieldOptions | undefined,
	own: CellLook
): FieldOptions => {
	const { look, ...rest } = own;
	// A mark alone, on a cell that shows as its column does.
	if (
		look?.hidden
		&& !rest.format
		&& !rest.dateFormat
		&& Object.keys(look).length === 1
	)
		return {
			...fieldOptions,
			look: { ...fieldOptions?.look, hidden: look.hidden }
		};
	const out = { ...fieldOptions };
	for (const o of SET) delete out[o];
	return { ...out, ...rest, look };
};

/** Writes a length of time in milliseconds as a clock does whose first part runs on. */
export function clockText(ms: number, clock: NonNullable<NumberLook['clock']>) {
	const two = (n: number) => String(n).padStart(2, '0');
	// A clock without seconds cuts them off, as Excel's does.
	const all =
		clock === 'h:mm'
			? Math.floor(Math.abs(ms) / 60_000 + 1e-9) * 60
			: Math.round(Math.abs(ms) / 1000);
	const minutes = Math.floor(all / 60);
	const [h, m, s] = [Math.floor(all / 3600), two(minutes % 60), two(all % 60)];
	const text = {
		'h:mm': `${h}:${m}`,
		'h:mm:ss': `${h}:${m}:${s}`,
		'm:ss': `${minutes}:${s}`,
		s: String(all)
	}[clock];
	return ms < 0 && all ? `-${text}` : text;
}

/**
 * Names what a cell's number counts, for a figure that must not add up two kinds: a percentage, a unit its
 * format writes, a currency; empty for a plain number.
 */
export function lookKind(fieldOptions: FieldOptions | undefined): string {
	if (fieldOptions?.format === 'percent') return '%';
	if (fieldOptions?.format === 'money') return fieldOptions.currency ?? '';
	return fieldOptions?.look?.times === undefined
		? (fieldOptions?.look?.after?.trim() ?? '')
		: '';
}
