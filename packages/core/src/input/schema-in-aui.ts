// Finds the JSON Schema an aui file names for a data file: `"schema": "orders.schema.json"` at its top, or in
// the `files` entry whose `match` names the file. Imports no options or translations, as hosts that only
// read files use it.
import { isPlainObject } from '../infer/guards';
import { parseJson } from '../infer/json';
import { entryPatterns, matchesName } from './file-pattern';

/** Names the key that holds a schema, when its value is a text (a field's options are an object). */
export const SCHEMA_KEY = 'schema';

/** Holds a schema as an aui file names it. */
export interface SchemaInAui {
	/** Holds what the file says, as written there: a path from its folder, or an address. */
	written: string;
	/** Holds the place in the file's `files` list of the entry that says it; unset, the file's top level. */
	entry?: number;
}

/** Takes the schema an aui file's object, or an entry of it, names; undefined for a field called `schema`. */
export function schemaIn(options: Record<string, unknown>): string | undefined {
	const named = options[SCHEMA_KEY];
	return typeof named === 'string' && named.trim() ? named.trim() : undefined;
}

/**
 * Finds the schema the aui file `text` names for the data file `name`: the last entry's that matches it and
 * names one, else the top level's. Undefined for none, and for a text that isn't JSON.
 */
export function schemaInAui(
	text: string | undefined,
	name: string
): SchemaInAui | undefined {
	// Most aui files name none: they aren't parsed for it.
	if (!text?.includes(`"${SCHEMA_KEY}"`)) return undefined;
	let raw: unknown;
	try {
		raw = parseJson(text);
	} catch {
		return undefined;
	}
	if (!isPlainObject(raw)) return undefined;
	const top = schemaIn(raw);
	let found: SchemaInAui | undefined = top ? { written: top } : undefined;
	if (Array.isArray(raw.files))
		for (const [entry, e] of raw.files.entries()) {
			if (!isPlainObject(e)) continue;
			const written = schemaIn(e);
			const match = written && entryPatterns(e.match);
			if (match && matchesName(match, name)) found = { written, entry };
		}
	return found;
}
