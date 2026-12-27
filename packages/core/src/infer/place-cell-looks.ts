// Hangs the looks a file states for single cells (cell-looks.ts) on the rows they are for, before anything
// formats them: the page, a report, an exported page and an embedded file each do it to the document they read.
import { parsePattern, type AuiOptions, type Path } from './aui';
import { isPlainObject, valueAt } from './guards';
import { rememberOrder } from './values/key-order';
import { hangLooks, rowLooks, type CellLooks } from './values/cell-looks';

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
