// Changes one value of a data file in place (core's edit.ts): only that value's characters, the
// file's comments, layout, line ends and encoding as they were.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { editValue, type EditRefusal } from '@arbitrary-ui/core/infer/edit';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { decodeBytes } from '@arbitrary-ui/core/input/decode';
import { encodeAs } from '@arbitrary-ui/core/input/encode';
import { formatOf } from '@arbitrary-ui/viewer/source';
import { queryMatches } from './export-file';

export interface ValueSet {
	/** Says where the value sits, as select names it: `$[2].total`. */
	path: string;
	/** Holds the characters the file had there. */
	was: string;
	/** Holds the characters it has now. */
	now: string;
	/** Says nothing was written: the file had the value already. */
	unchanged: boolean;
}

const WHY: Record<EditRefusal, string> = {
	format:
		"values of this format can't be changed yet. CSV, JSON and markdown tables can.",
	place:
		"the file doesn't write that value by itself: a computed column, a field its row leaves out, or text around a table.",
	broke:
		'with that value the file would read differently: rows or fields would be gone or added.'
};

/**
 * Sets the one value `query` finds in the file at `path` to `to`, the value as written, and writes
 * the file. A query that finds several values, or none, changes nothing.
 */
export function setValue(
	path: string,
	query: string,
	to: string,
	locale?: string
): ValueSet {
	const name = basename(path);
	const decoded = decodeBytes(new Uint8Array(readFileSync(path)), locale);
	const { text } = decoded;
	let parsed;
	try {
		parsed = parseResponse(text, name);
	} catch (e) {
		throw new Error(`${name}: couldn't read it.`, { cause: e });
	}
	const matches = queryMatches(parsed.value, query, name, 'set');
	if (matches.length !== 1)
		throw new Error(
			`set: ${query} finds ${matches.length} values in ${name}. Name one, such as ${stringify(matches[0].path)}.`
		);
	const [{ path: at }] = matches;
	const edit = editValue(text, at, to, formatOf(parsed), name);
	if (edit.refused) throw new Error(`set: ${name}: ${WHY[edit.refused]}`);
	const now = edit.text.slice(edit.range.start, edit.range.end);
	const shown = { path: query, was: edit.was, now };
	if (edit.text === text) return { ...shown, unchanged: true };
	const encoded = encodeAs(edit.text, decoded);
	if (!encoded.bytes)
		throw new Error(
			`set: ${name} is written in ${decoded.encoding}, which has no "${encoded.missing}".`
		);
	writeFileSync(path, encoded.bytes);
	return { ...shown, unchanged: false };
}
