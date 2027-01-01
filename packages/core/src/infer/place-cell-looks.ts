// Hangs the looks a file states for single cells (cell-looks.ts) on the rows they are for, before anything
// formats them: the page, a report, an exported page and an embedded file each do it to the document they read.
import {
	EACH,
	parsePattern,
	pathPattern,
	type AuiOptions,
	type FieldOptions,
	type Path
} from './aui';
import { isPlainObject, valueAt } from './guards';
import { rememberOrder } from './values/key-order';
import {
	hangLooks,
	rowLooks,
	withLook,
	type CellLook,
	type CellLooks
} from './values/cell-looks';
import { copyKeepingWritten } from './values/written-digits';
import { assignOwn, setOwn } from './record';

/** Remembers which rows a list's looks were hung on, so another draw of the page doesn't do it again. */
const DONE = new WeakMap<object, CellLooks>();

function placeOn(rows: readonly unknown[], stated: CellLooks) {
	if (DONE.get(rows) === stated) return;
	DONE.set(rows, stated);
	const patterns = rowLooks(stated);
	let i = 0;
	for (const [pattern, count] of stated.rows) {
		const looks = patterns[pattern];
		for (let n = 0; n < count; n++, i++) {
			const row = rows[i];
			if (looks && typeof row === 'object' && row !== null)
				hangLooks(row, looks);
		}
	}
}

/** Lists the options that name how a cell shows, of all a column has. */
const lookOf = ({
	format,
	currency,
	decimals,
	sourceUnit,
	dateFormat,
	look
}: FieldOptions): CellLook => ({
	...(format && { format }),
	...(currency && { currency }),
	...(decimals !== undefined && { decimals }),
	...(sourceUnit && { sourceUnit }),
	...(dateFormat && { dateFormat }),
	...(look && { look })
});

/**
 * Takes rows a query found out of their sheets. They are a list of their own, which none of the sheets' options
 * reach, so each cell keeps its column's look as its own, and a column its heading. Gives the rows, copied, as the
 * same rows may show in their sheet too, and the options of the list. Undefined where no row is of a sheet that says
 * how its cells show. `paths` says where each row sits in the document `stated` names.
 */
export function rowsFound(
	found: readonly unknown[],
	paths: readonly Path[],
	...stated: (AuiOptions | undefined)[]
): { rows: unknown[]; options: AuiOptions } | undefined {
	const options = assignOwn({}, ...stated) as AuiOptions;
	const sheets = new Map<string, ReturnType<typeof sheetAt>>();
	const looks: CellLook[] = [];
	const patterns: CellLooks['patterns'] = [];
	const rows: CellLooks['rows'] = [];
	const known = new Map<string, number>();
	/** Holds each column's heading, undefined where two sheets give it another. */
	const labels = new Map<string, string | undefined>();
	for (const path of paths) {
		const at = path.at(-1);
		const name = pathPattern(path.slice(0, -1));
		if (!sheets.has(name)) {
			const sheet = sheetAt(options, path.slice(0, -1));
			sheets.set(name, sheet);
			for (const [c, o] of Object.entries(sheet?.columns ?? {}))
				labels.set(
					c,
					labels.has(c) && labels.get(c) !== o.label ? undefined : o.label
				);
		}
		const sheet = sheets.get(name);
		if (!sheet || typeof at !== 'number') {
			rows.push([-1, 1]);
			continue;
		}
		const own = sheet.patternAt(at);
		const key = `${name} ${own}`;
		let pattern = known.get(key);
		if (pattern === undefined) {
			const cells: Record<string, CellLook> = Object.fromEntries(
				Object.entries(sheet.columns).map(([c, o]) => [c, lookOf(o)])
			);
			for (const [c, i] of Object.entries(sheet.looks.patterns[own] ?? {}))
				setOwn(
					cells,
					c,
					lookOf(withLook(sheet.columns[c], sheet.looks.looks[i]))
				);
			pattern =
				patterns.push(
					Object.fromEntries(
						Object.entries(cells).flatMap(([c, look]) =>
							Object.keys(look).length ? [[c, looks.push(look) - 1]] : []
						)
					)
				) - 1;
			known.set(key, pattern);
		}
		rows.push([pattern, 1]);
	}
	if (![...sheets.values()].some(Boolean)) return undefined;
	const cellLooks = { looks, patterns, rows };
	const copies = found.map((r) =>
		typeof r === 'object' && r !== null ? copyKeepingWritten(r) : r
	);
	placeOn(copies, cellLooks);
	return {
		rows: copies,
		options: {
			$: { cellLooks },
			...Object.fromEntries(
				[...labels].flatMap(([c, label]) =>
					label === undefined ? [] : [[pathPattern([EACH, c]), { label }]]
				)
			)
		}
	};
}

/** Gives what the options say of the list at `path`: its cells' looks, its columns' options, and each row's pattern. */
function sheetAt(options: AuiOptions, path: Path) {
	const looks = options[pathPattern(path)]?.cellLooks;
	if (!looks) return undefined;
	const columns: Record<string, FieldOptions> = {};
	for (const [pattern, o] of Object.entries(options)) {
		const at = parsePattern(pattern);
		if (
			at?.length === path.length + 2
			&& at[path.length] === '*'
			&& path.every((k, i) => at[i] === String(k))
		)
			setOwn(columns, at.at(-1)!, o);
	}
	/** Lists the row after each run of rows alike. */
	let end = 0;
	const ends = looks.rows.map(([, count]) => (end += count));
	return {
		looks,
		columns,
		patternAt: (row: number) => {
			let [low, high] = [0, ends.length];
			while (low < high) {
				const middle = (low + high) >> 1;
				if (ends[middle] > row) high = middle;
				else low = middle + 1;
			}
			return looks.rows[low]?.[0] ?? -1;
		}
	};
}

/** Hangs the look of row `at` on it alone, where a query left nothing else of its sheet. */
function placeOnRow(row: object, at: number, stated: CellLooks) {
	let first = 0;
	for (const [pattern, count] of stated.rows) {
		if (at < first + count) {
			const looks = rowLooks(stated)[pattern];
			if (looks) hangLooks(row, looks);
			return;
		}
		first += count;
	}
}

/** Remembers the order of the keys of the object `pattern` names, where `value` holds it. */
function placeOrder(
	value: unknown,
	path: Path,
	pattern: string,
	keys: string[]
) {
	const at = pattern.trim() === '$' ? [] : (parsePattern(pattern) ?? []);
	if (at.length < path.length || path.some((k, i) => at[i] !== String(k)))
		return;
	const holder = valueAt(value, at.slice(path.length));
	if (isPlainObject(holder)) rememberOrder(holder, keys);
}

/**
 * Hangs the looks `layers` state on the rows they are for, with the order of keys they state, and gives `value` back. `path` says where it sits in
 * the document the options name.
 */
export function placeCellLooks<T>(
	value: T,
	path: Path,
	...layers: (AuiOptions | undefined)[]
): T {
	for (const options of layers)
		for (const [pattern, stated] of Object.entries(options ?? {})) {
			const { cellLooks, keyOrder } = stated;
			if (keyOrder) placeOrder(value, path, pattern, keyOrder);
			if (!cellLooks) continue;
			const sheet = parsePattern(pattern);
			if (!sheet) continue;
			const shared = Math.min(sheet.length, path.length);
			if (sheet.slice(0, shared).some((s, i) => s !== String(path[i])))
				continue;
			if (path.length <= sheet.length) {
				const rest = sheet
					.slice(path.length)
					.map((s) => (/^\d+$/.test(s) ? Number(s) : s));
				const rows =
					valueAt(value, rest) ?? valueAt(value, sheet.slice(path.length));
				if (Array.isArray(rows)) placeOn(rows, cellLooks);
			} else if (
				path.length === sheet.length + 1
				&& typeof value === 'object'
				&& value !== null
			)
				placeOnRow(value, Number(path[sheet.length]), cellLooks);
		}
	return value;
}
