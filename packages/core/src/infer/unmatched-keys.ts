// Finds the keys of an aui file that match nothing in the data: a field name no field has, a path
// that leads nowhere. Their options then do nothing, and nothing else says so.
import { parsePattern, type AuiOptions } from './aui';
import { isPlainObject } from './guards';
import { convertedKey } from './values/convert';
import { unknownNames, type UnknownName } from './closest-name';

/** Lists every field name in `value`, every item of every list read. */
function fieldNames(value: unknown): Set<string> {
	const names = new Set<string>();
	const walk = (v: unknown) => {
		if (Array.isArray(v)) for (const x of v) walk(x);
		else if (isPlainObject(v))
			for (const [k, x] of Object.entries(v)) {
				names.add(k);
				walk(x);
			}
	};
	walk(value);
	return names;
}

/** Tells whether a path's segments (parsePattern's) lead to something in `value`; `*` is any item or entry. */
function leadsSomewhere(segments: readonly string[], value: unknown): boolean {
	if (!segments.length) return true;
	const [s, ...rest] = segments;
	if (Array.isArray(value)) {
		if (s === '*') return value.some((x) => leadsSomewhere(rest, x));
		return /^\d+$/.test(s) && Number(s) < value.length
			? leadsSomewhere(rest, value[Number(s)])
			: false;
	}
	if (!isPlainObject(value)) return false;
	if (s === '*')
		return Object.values(value).some((x) => leadsSomewhere(rest, x));
	return Object.hasOwn(value, s) && leadsSomewhere(rest, value[s]);
}

/** Lists the columns the options add, which a key may name as it names a field: computed and converted ones. */
export function addedNames(auiOptions: AuiOptions): Set<string> {
	const out = new Set<string>();
	for (const [key, options] of Object.entries(auiOptions)) {
		for (const name of Object.keys(options.compute ?? {})) out.add(name);
		if (options.convert) {
			const name = parsePattern(key)?.at(-1) ?? key.trim();
			out.add(convertedKey(name, options.convert));
		}
	}
	return out;
}

/**
 * Lists the keys among `keys` that match nothing in `value`: a field name no field has, and a path
 * that leads nowhere, each with the closest field name. A column the options add (`auiOptions`, as
 * they apply) counts as a field. `"$"` always matches.
 */
export function unmatchedKeys(
	keys: Iterable<string>,
	value: unknown,
	auiOptions: AuiOptions
): UnknownName[] {
	const names = fieldNames(value);
	const added = addedNames(auiOptions);
	const known = new Set([...names, ...added]);
	const out: UnknownName[] = [];
	for (const key of keys) {
		const segments = parsePattern(key);
		if (segments === undefined) {
			out.push(...unknownNames([key.trim()], known));
			continue;
		}
		if (leadsSomewhere(segments, value)) continue;
		const last = segments.at(-1);
		const parent = segments.slice(0, -1);
		const toParent = last !== undefined && leadsSomewhere(parent, value);
		// A path to a column the options add: what leads to its table is in the data.
		if (toParent && added.has(last)) continue;
		out.push({ name: key, ...pathSuggestion(key, last, toParent, known) });
	}
	return out;
}

/**
 * Gives the path to the closest field, where the path leads up to the last field and the key writes
 * that field plainly at its end (`$.rows[].amont` → `$.rows[].Amount`); else nothing.
 */
function pathSuggestion(
	key: string,
	last: string | undefined,
	toParent: boolean,
	known: ReadonlySet<string>
): { suggestion?: string } {
	const written = key.trimEnd();
	if (!toParent || last === undefined || !written.endsWith(last)) return {};
	const [hit] = unknownNames([last], known);
	return hit?.suggestion === undefined
		? {}
		: { suggestion: written.slice(0, -last.length) + hit.suggestion };
}
