// Finds the values an option names as the file writes them (`"filter": ["ja"]`, `"values": { "1.420,50": … }`) once the
// file's locale has read them as others (true, 1420.5).
import type { FieldOptions, FilterOption, FilterValue } from './aui-options';
import { readText } from './values/source-locale';

/** Holds what was made of an option's value, by how the column is read: options are asked for again and again. */
const MADE = new WeakMap<object, Map<string, unknown>>();

function once<T extends object>(of: T, key: string, make: () => T): T {
	let by = MADE.get(of);
	if (!by) MADE.set(of, (by = new Map()));
	let made = by.get(key) as T | undefined;
	if (!made) by.set(key, (made = make()));
	return made;
}

/**
 * Keys a map of values by what they read as; a key that names a value as read stays, and wins. So does one that is a
 * number either way (`1.234`): the page writes a name given there by the value it read.
 */
function keyed<V>(
	map: Record<string, V>,
	read: (text: string) => FilterValue | undefined
): Record<string, V> {
	const own: [string, V][] = [];
	const asRead: [string, V][] = [];
	for (const [text, v] of Object.entries(map)) {
		const value = read(text);
		if (value !== undefined) asRead.push([String(value), v]);
		if (value === undefined || String(Number(text)) === text)
			own.push([text, v]);
	}
	return Object.fromEntries([...asRead, ...own]);
}

function filterRead(
	h: Exclude<FilterOption, string>,
	read: (text: string) => FilterValue | undefined
): Exclude<FilterOption, string> {
	/** Gives a text and what it reads as: a cell that isn't read is still that text. */
	const both = (v: FilterValue): FilterValue[] => {
		const value = typeof v === 'string' ? read(v) : undefined;
		return value === undefined ? [v] : [v, value];
	};
	if (Array.isArray(h)) return h.flatMap(both);
	return {
		...h,
		...(h.except && { except: h.except.flatMap(both) }),
		...(h.equals && { equals: h.equals.flatMap(both).map(String) }),
		// A part of a text is looked for in the text (applyFilters), which an exported page doesn't hold: there a
		// whole word for yes or no is found by its value.
		...(h.contains && {
			contains: h.contains.flatMap((s) =>
				typeof read(s) === 'boolean' ? [s, String(read(s))] : [s]
			)
		})
	};
}

/** Lets the options of a column read by its file's locale name its values as the file writes them. */
export function withWordsRead(o: FieldOptions): FieldOptions {
	const { reading, values, tones, icons, filter } = o;
	if (!reading || !(values || tones || icons || filter)) return o;
	const key = `${reading.locale} ${reading.decimal} ${o.unread}`;
	const read = (text: string) => readText(text, reading, !!o.unread);
	return {
		...o,
		...(values && { values: once(values, key, () => keyed(values, read)) }),
		...(tones && { tones: once(tones, key, () => keyed(tones, read)) }),
		...(icons && { icons: once(icons, key, () => keyed(icons, read)) }),
		...(typeof filter === 'object' && {
			filter: once(filter, key, () => filterRead(filter, read))
		})
	};
}
