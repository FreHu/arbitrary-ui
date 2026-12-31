// Changes one value of a data file in place (core's edit.ts): only that value's characters, the
// file's comments, layout, line ends and encoding as they were.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
import {
	editValue,
	numberTurnsText,
	type EditRefusal
} from '@arbitrary-ui/core/infer/edit';
import { queried } from '@arbitrary-ui/core/infer/as-shown';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import { jsonString } from '@arbitrary-ui/core/infer/json';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { decodeBytes } from '@arbitrary-ui/core/input/text-in';
import { encodeForSave } from '@arbitrary-ui/core/input/fit-encoding';
import { writeInPlace } from '@arbitrary-ui/node/write-in-place';
import { formatOf } from '@arbitrary-ui/viewer/source';
import { queryMatches, readDocument } from './export-file';
import { endTimeLimit } from './time-limit';

export interface ValueSet {
	/** Says where the value sits, as select names it: `$[2].total`. */
	path: string;
	/** Holds the characters the file had there. */
	was: string;
	/** Holds the characters it has now. */
	now: string;
	/** Says nothing was written: the file had the value already. */
	unchanged: boolean;
	/** Says that the file has text now where it had numbers: this value, or the others of its column. */
	numberToText?: true;
	/** Says the same of dates. */
	dateToText?: true;
	/** Says that it is the others of the column that are text now. */
	othersToText?: true;
	/** Says that the file had no such key or cell, and has one now: a key mistyped adds one. */
	added?: true;
}

const WHY: Record<EditRefusal, string> = {
	format:
		"values of this format can't be changed yet. CSV, JSON and markdown tables can.",
	place:
		"the file doesn't write that value by itself, and has no place for it: a computed column, a column its header lacks, a whole row, or text around a table.",
	totals:
		'the last row adds up this column, which alone tells it from the items: with that value it would read as one of them. Change the total in a text editor too.',
	taken: 'the table has a column of that name.',
	item: "it is an item of a list in one cell, which is set whole: name the cell, as in '$[0].tags'.",
	broke:
		'with that value the file would read differently: rows or fields would be gone or added.'
};

/** Matches one step of a query that names a place: `.total`, `[3]`, `['unit price']`. */
const STEP =
	/\.([A-Za-z_][\w-]*)|\[(\d+)\]|\['((?:[^'\\]|\\.)*)'\]|\["((?:[^"\\]|\\.)*)"\]/y;

/**
 * Reads a query that names one place (`$[1].total`, `$.blocks[0].rows[2]['Took (s)']`) as that
 * place, whether a value is written there or not; undefined for a query that searches.
 */
export function placeNamed(query: string): Path | undefined {
	const q = query.trim();
	if (!q.startsWith('$')) return undefined;
	const path: (string | number)[] = [];
	STEP.lastIndex = 1;
	while (STEP.lastIndex < q.length) {
		const m = STEP.exec(q);
		if (!m) return undefined;
		const [, name, index, single, double] = m;
		if (index !== undefined) path.push(Number(index));
		else if (double !== undefined) {
			// As pathPattern writes a key: its escapes are JSON's.
			const key = jsonString(`"${double}"`);
			if (key === undefined) return undefined;
			path.push(key);
		} else path.push(name ?? single.replace(/\\(.)/g, '$1'));
	}
	return path;
}

/** Gives the place of the one value a searching query finds; several, or none, is an error. */
function oneMatch(value: unknown, query: string, name: string): Path {
	// On the values in the file, masked or not: a mask is for a recipient, and set edits the original.
	const matches = queryMatches(value, query, name, 'set', undefined);
	if (matches.length !== 1)
		throw new Error(
			`set: ${query} finds ${matches.length} values in ${name}. Name one, such as '${pathPattern(matches[0].path)}'.`
		);
	return matches[0].path;
}

/**
 * Sets the one value `query` finds in the file at `path` to `to`, the value as written, and writes
 * the file. A query that finds several values, or none, changes nothing.
 */
export async function setValue(
	path: string,
	query: string,
	to: string,
	locale?: string
): Promise<ValueSet> {
	const name = basename(path);
	const bytes = new Uint8Array(readFileSync(path));
	const decoded = decodeBytes(bytes, locale);
	const { text } = decoded;
	// Read as query and export read it, its aui file included: a CSV whose aui file says it has no
	// header numbers its rows from the first line, one written the German way holds 1.5 where it says 1,5.
	const { reading } = await readDocument(
		path,
		{ sidecars: true, language: 'en' },
		locale
	);
	let parsed;
	try {
		parsed = parseResponse(text, name, reading);
	} catch (e) {
		throw new Error(`${name}: couldn't read it.`, { cause: e });
	}
	const at = placeNamed(query) ?? oneMatch(parsed.value, query, name);
	const format = formatOf(parsed);
	// Writing moves the rest of the file: what another program adds to its lines meanwhile would be lost.
	const edit =
		format === 'ndjson'
			? { refused: 'format' as const }
			: editValue(text, at, to, format, name, reading);
	if (edit.refused) throw new Error(`set: ${name}: ${WHY[edit.refused]}`);
	const now = edit.text.slice(edit.range.start, edit.range.end);
	const shown = {
		path: query,
		was: edit.was,
		now,
		...((edit.toText?.was === 'numbers'
			|| numberTurnsText(text, at, to, format, reading)) && {
			numberToText: true as const
		}),
		...(edit.toText?.was === 'dates' && { dateToText: true as const }),
		...(edit.toText?.others && { othersToText: true as const }),
		...(valueAt(queried(parsed.value), at) === undefined && {
			added: true as const
		})
	};
	if (edit.text === text) return { ...shown, unchanged: true };
	// UTF-8 changes where it is on disk: an agent setting value after value in a large file would
	// otherwise write the whole file each time.
	if (decoded.encoding === 'utf-8') {
		endTimeLimit();
		const done = await writeInPlace(path, {
			start: edit.range.start,
			end: edit.range.start + edit.was.length,
			text: now,
			was: edit.was
		});
		if (done === 'written') return { ...shown, unchanged: false };
		if (done === 'changed')
			throw new Error(`set: ${name} changed while it was read. Run set again.`);
	}
	const saved = encodeForSave(edit.text, { name, decoded, bytes });
	if (!saved.bytes)
		throw new Error(
			`set: ${name} is written in ${decoded.encoding}, which has no "${saved.missing}".`
		);
	endTimeLimit();
	writeFileSync(path, saved.bytes);
	// A character the encoding lacks went as an escape: what the file holds says so.
	const longer = saved.decoded.text.length - edit.text.length;
	return {
		...shown,
		now: saved.decoded.text.slice(edit.range.start, edit.range.end + longer),
		unchanged: false
	};
}
