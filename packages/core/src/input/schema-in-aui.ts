// Finds the JSON Schema an aui file names for a data file: `"$": { "schema": "orders.schema.json" }` at its
// top, or in the entry of `files` whose `match` names the file. Imports no options or translations, as hosts
// that only read files use it.
import { entriesOf, matchOf, schemaOf } from '../infer/file-settings';
import { parseJson } from '../infer/json';
import { matchesName } from './file-pattern';

/** Holds a schema as an aui file names it. */
export interface SchemaInAui {
	/** Holds what the file says, as written there: a path from its folder, or an address. */
	written: string;
	/** Holds the place in the file's `files` list of the entry that says it; unset, the file's top level. */
	entry?: number;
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
	if (!text?.includes('"schema"')) return undefined;
	let file: unknown;
	try {
		file = parseJson(text);
	} catch {
		return undefined;
	}
	const top = schemaOf(file);
	let found: SchemaInAui | undefined = top ? { written: top } : undefined;
	for (const [entry, e] of entriesOf(file).entries()) {
		const written = schemaOf(e);
		const match = written && matchOf(e);
		if (match && matchesName(match, name)) found = { written, entry };
	}
	return found;
}
