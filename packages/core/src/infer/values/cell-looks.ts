// Remembers how single cells show where their file formats each cell, not each column, as a workbook does: 6.7%
// above 79,195 million in one column. The data stays plain values, so a query, a formula and a copy get 0.067.
// The file states its looks as an option of the sheet (`cellLooks`), which travels with the options to every
// host and exported page. Before anything formats, placeCellLooks (place-cell-looks.ts) hangs them on the rows themselves, kept by
// the object holding the values and carried to its copies as written digits are (written-digits.ts).
import type { FieldOptions } from '../aui-options';
import { stringify } from '../json';

/** Holds what a number format says that no option of the aui file does. Set by the reader of a file, never written in one. */
export interface NumberLook {
	/** Leaves out the separator of thousands: always, or only in whole numbers of four digits, as a year is. */
	ungrouped?: 'always' | 'short';
	/** Fills the whole part with zeros from the left to this many digits: a postcode. */
	digits?: number;
	/** Counts the decimals always there, where the rest of `decimals` show only as far as the number has them. */
	least?: number;
	/** Shows the number times this, the value itself unchanged: `#,##0,,` shows millions. */
	times?: number;
	/** Writes this before and after the number, as the format has it: ` bps`. */
	before?: string;
	after?: string;
	/**
	 * Says how a negative number shows, and a zero, where that is otherwise than a minus before the rest, or the same as a
	 * positive number: `3 down` beside `3 up`, no plus on a zero. Parentheses and a dash are left out by the reader.
	 */
	negative?: SignLook;
	zero?: SignLook;
	/** Says the cell holds what a spreadsheet writes for no answer (`#N/A`): said, but quieter than a value. */
	quiet?: true;
	/** Holds the formula of a cell whose file saved no result for it, shown in place of a value: `=B2*C2`. */
	formula?: string;
	/** Holds that formula with its cells named from its own, the same in every row it was filled down to: two are compared by it. */
	relative?: string;
	/** Writes a length of time as a clock that runs on past a day: `37:30` under `[h]:mm`, in the units named. */
	clock?: 'h:mm' | 'h:mm:ss' | 'm:ss' | 's';
	/** Says the sender hid the row or column the cell is in; `said`, that the cell names it and says so in words. */
	hidden?: true | 'said';
}

/** Holds what a number format's own section for one sign writes around the number, whose minus it leaves to the section. */
export interface SignLook {
	before?: string;
	after?: string;
	/** Stands for the number: `loss`. */
	text?: string;
	/** Holds the section's decimals where they are others. */
	decimals?: number;
	/** Says the section writes the number as it is, not scaled or as a percentage (`General`). */
	general?: true;
	/** Says the section is empty: the sheet shows nothing. */
	hidden?: true;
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
let withFormulas = false;

/** Tells whether any cell has a look of its own: formatting can skip looking when none has. */
export const anyCellLooks = () => placed;

/** Works out the looks of each pattern, shared by its rows. */
export function rowLooks({ looks, patterns, columns }: CellLooks): RowLooks[] {
	withFormulas ||= looks.some((l) => l.look?.formula !== undefined);
	return patterns.map((p) => ({
		cells: new Map(Object.entries(p).map(([column, i]) => [column, looks[i]])),
		columns
	}));
}

/** Tells whether any cell holds a formula without a result: comparing can skip looking when none has. */
export const anyFormulas = () => withFormulas;

/** Hangs looks on a row. */
export function hangLooks(row: object, looks: RowLooks) {
	placed = true;
	LOOKS.set(row, looks);
}

/** Carries the looks of `from`'s cells to `to`, a copy of it. */
export function keepCellLooks(from: object, to: object) {
	const looks = placed ? LOOKS.get(from) : undefined;
	if (looks) LOOKS.set(to, looks);
}

/** Carries the look of the cell `from[key]` to `to[as]`, the same value in a line of a comparison. */
export function carryCellLook(
	from: unknown,
	key: string | number,
	to: object,
	as: string
) {
	if (!placed || typeof from !== 'object' || from === null) return;
	const row = LOOKS.get(from);
	const own = row?.cells.get(String(key));
	if (!own) return;
	const stated = row!.columns?.[String(key)];
	const there = LOOKS.get(to);
	LOOKS.set(to, {
		cells: new Map([...(there?.cells ?? []), [as, own]]),
		columns:
			stated || there?.columns
				? { ...there?.columns, ...(stated && { [as]: stated }) }
				: undefined
	});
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
	// What a reader chose shows, in a cell its sender hid too; a formula has no value to show by it.
	const { hidden, formula } = own.look ?? {};
	return hidden || formula !== undefined
		? {
				look: {
					...(hidden && { hidden: true }),
					...(formula !== undefined && { formula })
				}
			}
		: undefined;
}

/** Holds a formula its file saved no result for: as it shows, and as it is compared. */
export type UnansweredFormula = Pick<NumberLook, 'relative'> & {
	formula: string;
};

/** Finds the formula of the cell `holder[key]` where its file saved no result for it: a cell that isn't empty and has no value. */
export function unansweredAt(
	holder: unknown,
	key: string | number
): UnansweredFormula | undefined {
	if (!withFormulas || typeof holder !== 'object' || holder === null)
		return undefined;
	const look = LOOKS.get(holder)?.cells.get(String(key))?.look;
	// A mask over it is a value.
	return look?.formula !== undefined
		&& (holder as Record<string, unknown>)[key] === null
		? { formula: look.formula, relative: look.relative }
		: undefined;
}

/** Gives the formula unansweredAt finds, as it shows. */
export const formulaAt = (holder: unknown, key: string | number) =>
	unansweredAt(holder, key)?.formula;

/** Puts a formula without a result on `holder[key]`, which is null: a change says what its cell showed. */
export function hangFormula(
	holder: object,
	key: string,
	look: UnansweredFormula
) {
	const there = LOOKS.get(holder);
	LOOKS.set(holder, {
		cells: new Map([...(there?.cells ?? []), [key, { look }]]),
		columns: there?.columns
	});
}

/** Tells whether two cells hold the same formula: the same text, or the same cells seen from where each stands. */
export const sameFormula = (
	a: UnansweredFormula | undefined,
	b: UnansweredFormula | undefined
) =>
	!!a
	&& !!b
	&& (a.formula === b.formula
		|| (a.relative !== undefined && a.relative === b.relative));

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

/** Lists what of a look says something of the number itself, not of where its separators go or who hid it. */
const OF_NUMBER = [
	'digits',
	'least',
	'times',
	'before',
	'after',
	'negative',
	'zero'
] as const satisfies readonly (keyof NumberLook)[];

const LOOK = ['ungrouped', 'clock', ...OF_NUMBER] as const;

/** Gives a look where it says something of the number itself; undefined where it only marks the cell as hidden, say. */
export const numberLook = (look: NumberLook | undefined) =>
	look && OF_NUMBER.some((k) => look[k] !== undefined) ? look : undefined;

/** Spells out all that says how a cell shows, the same for two cells that show alike, one hidden by its sender or not. */
export const lookKey = (o: FieldOptions | undefined): string =>
	stringify([...SET.map((k) => o?.[k]), ...LOOK.map((k) => o?.look?.[k])]);

/** Matches what a format writes around a number for its sign alone. */
const FOR_SIGN = /[+▲▼△▽↑↓▴▾]/g;

/**
 * Gives the options that write a figure over cells of these: theirs where all share one look. Over cells of several,
 * what they agree on, without a plus, arrows and scales, which would say something of the ones that have none.
 */
export function sharedOptions(
	all: readonly (FieldOptions | undefined)[]
): FieldOptions | undefined {
	const [first] = all;
	if (all.length < 2) return first;
	const agreed = <T>(of: (o: FieldOptions | undefined) => T) =>
		all.every((o) => of(o) === of(first)) ? of(first) : undefined;
	const text = (side: 'before' | 'after') =>
		agreed((o) => o?.look?.[side]?.replace(FOR_SIGN, '').trim())
			? first!.look![side]!.replace(FOR_SIGN, '')
			: undefined;
	const times = agreed((o) => o?.look?.times);
	const ungrouped = agreed((o) => o?.look?.ungrouped);
	const [before, after] = [text('before'), text('after')];
	const look: NumberLook = {
		...(ungrouped && { ungrouped }),
		...(times !== undefined && { times }),
		...(before && { before }),
		...(after && { after })
	};
	// Statements name the currency in the first row only.
	const money = all.find((o) => o?.format === 'money' && o.currency);
	const decimals = all.map((o) => o?.decimals);
	return {
		...(money ?? first),
		decimals: decimals.every((d) => d !== undefined)
			? Math.max(...decimals)
			: undefined,
		look: Object.keys(look).length ? look : undefined
	};
}

/** Gives the options that write how much a cell of these moved: its unit and scale, without what its format writes for a sign. */
export const changeOptions = (o: FieldOptions): FieldOptions =>
	sharedOptions([
		o,
		{ ...o, look: { ...o.look, negative: { hidden: true } } }
	])!;

/**
 * Names what a cell's number counts, for a figure that must not add up two kinds: a percentage, a unit its
 * format writes, a currency; empty for a plain number. A percent sign written beside the number, which isn't scaled
 * for it, is a unit: 4.2 under `0.0"%"` and 0.067 under `0.0%` count differently.
 */
export function lookKind(fieldOptions: FieldOptions | undefined): string {
	if (fieldOptions?.format === 'percent') return '%';
	if (fieldOptions?.format === 'money') return fieldOptions.currency ?? '';
	const unit =
		fieldOptions?.look?.times === undefined
			? fieldOptions?.look?.after?.replace(FOR_SIGN, '').trim()
			: undefined;
	return unit ? `"${unit}"` : '';
}
