// Turns the number format of each cell into how it shows: every number of a grid, whose columns mix kinds, and in
// a table the cells whose format says something else than their column's.
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	lookKey,
	numberLook,
	type CellLook,
	type CellLooks
} from '@arbitrary-ui/core/infer/values/cell-looks';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { GRID_ROW } from '@arbitrary-ui/core/infer/column-letters';
import type { JsonCell, SheetTable } from './document';
import { optionsOf } from './format-options';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Shows a number with no format as Excel does, but for the separators that make a long one readable: a year has none. */
const GENERAL: CellLook = { format: 'number', look: { ungrouped: 'short' } };

/** Matches a number with a fraction, which a column of whole numbers would round. */
const rounds = (n: number, decimals: number) =>
	Number(n.toFixed(Math.min(decimals, 100))) !== n;

/** Shows the errors that say no more than that there is no value more quietly than the rest. */
const QUIET: CellLook = { look: { quiet: true } };
const isQuiet = (value: JsonCell) => value === '#N/A' || value === '#NULL!';

/** Remembers what each format code says: a workbook has few, and a cell each. */
const read = new Map<string, FieldOptions | undefined>();
function optionsFor(code: string | null): FieldOptions | undefined {
	if (code === null) return undefined;
	if (!read.has(code)) read.set(code, optionsOf(code));
	return read.get(code);
}

/** Gives how a cell of a grid shows; undefined for a text, a yes or no and a date, which say it themselves. */
function gridLook(value: JsonCell, code: string | null): CellLook | undefined {
	if (isQuiet(value)) return QUIET;
	const own = optionsFor(code);
	if (typeof value === 'number')
		return own?.format && own.format !== 'text' ? own : GENERAL;
	return own?.dateFormat === 'month' || own?.look?.clock ? own : undefined;
}

/** Gives how a cell of a table shows where its column's format, `of`, would say something wrong of it. */
function oddLook(
	value: JsonCell,
	code: string | null,
	of: FieldOptions | undefined
): CellLook | undefined {
	if (isQuiet(value)) return QUIET;
	const own = optionsFor(code);
	if (own?.look?.clock)
		return own.look.clock === of?.look?.clock ? undefined : own;
	if (typeof value !== 'number')
		return own?.dateFormat
			&& own.dateFormat !== of?.dateFormat
			&& [own.dateFormat, of?.dateFormat].includes('month')
			? own
			: undefined;
	const decimals = of?.decimals;
	if (!own?.format || own.format === 'text')
		// A cell without a format goes with its column, unless that would round it, scale it or write something
		// around it.
		return decimals !== undefined
			&& (of?.format === 'percent'
				|| numberLook(of?.look)
				|| rounds(value, decimals))
			? GENERAL
			: undefined;
	const same = {
		...own,
		decimals,
		look: { ...own.look, ungrouped: undefined }
	};
	return (own.decimals ?? 0) > (decimals ?? 100)
		|| lookKey(same)
			!== lookKey({ ...of, look: { ...of?.look, ungrouped: undefined } })
		? own
		: undefined;
}

/**
 * Lists how the cells of a sheet show, each its own way; undefined where none does. `columns` holds what the
 * file states for its whole columns.
 */
export function cellLooksOf(
	t: SheetTable,
	columns: Record<string, FieldOptions>
): CellLooks | undefined {
	const looks: CellLook[] = [];
	const placeOf = new Map<string, number>();
	const place = (look: CellLook) => {
		const key = stringify(look);
		let i = placeOf.get(key);
		if (i === undefined) placeOf.set(key, (i = looks.push(look) - 1));
		return i;
	};
	const patterns: Record<string, number>[] = [];
	const patternOf = new Map<string, number>();
	const rows: CellLooks['rows'] = [];
	t.records.forEach((record, i) => {
		const pattern: Record<string, number> = {};
		let any = false;
		const hiddenRow = !!t.hiddenRecords?.has(i);
		for (const c of t.columns) {
			if (!Object.hasOwn(record, c)) continue;
			const isRow = t.grid && c === GRID_ROW;
			const code = t.formats[c]?.[i] ?? null;
			let look: CellLook | undefined;
			const formula = t.formulas?.[i]?.[c];
			if (formula)
				look = { look: { formula: formula.text, relative: formula.relative } };
			else if (!isRow)
				look = t.grid
					? gridLook(record[c], code)
					: oddLook(record[c], code, columns[c]);
			if (hiddenRow || t.hiddenColumns?.has(c))
				look = {
					...look,
					look: { ...look?.look, hidden: isRow ? 'said' : true }
				};
			if (!look) continue;
			any = true;
			setOwn(pattern, c, place(look));
		}
		let n = -1;
		if (any) {
			const key = stringify(pattern);
			const known = patternOf.get(key);
			n = known ?? patterns.push(pattern) - 1;
			if (known === undefined) patternOf.set(key, n);
		}
		const last = rows.at(-1);
		if (last?.[0] === n) last[1]++;
		else rows.push([n, 1]);
	});
	// Without a look of its own the sheet still says it has columns, for the rows a query takes out of it.
	if (!looks.length)
		return !t.grid && Object.keys(columns).length
			? { looks: [], patterns: [], rows: [] }
			: undefined;
	const stated = Object.fromEntries(
		Object.entries(columns).flatMap(([c, o]) => {
			const own = Object.entries(o).filter(([name]) => name !== 'look');
			return own.length ? [[c, Object.fromEntries(own) as CellLook]] : [];
		})
	);
	return {
		looks,
		patterns,
		rows,
		...(Object.keys(stated).length && { columns: stated })
	};
}
