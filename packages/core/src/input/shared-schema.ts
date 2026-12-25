// Works out what one JSON Schema for several files needs, the same for the command line and VS Code: which of
// the files picked are data, why some can't share one, what to call it, and the `files` entry of their
// folder's `aui.json` that names it for them. Reads and writes nothing.
import { t } from '../i18n/language.svelte';
import {
	auiUneditable,
	readLoosely,
	withFileEntry,
	type AuiUneditable
} from '../infer/aui-edit';
import {
	entriesOf,
	fileSettings,
	matchOf,
	ROOT_KEY,
	schemaOf
} from '../infer/file-settings';
import { isPlainObject } from '../infer/guards';
import { fileStem } from './file-name';
import { matchesName } from './file-pattern';
import { schemaInAui } from './schema-in-aui';
import { isAuiFile, isSchemaName } from './sidecar';

/** Tells whether a file goes with data, as a name pattern such as `orders*.json` also picks: an aui file, a schema. */
export const goesWithData = (name: string) =>
	isAuiFile(name) || isSchemaName(name);

/** Says that a file picked with others isn't described. */
export const notDescribed = (name: string) =>
	t('sharedSchema.notData', { name });

/** Says that a file's masks aren't known, so no schema is made: it could tell what they hide. */
export const masksUnknown = (name: string) =>
	t('sharedSchema.masksUnknown', { name });

/** Names what a file holds at its top, for the message that two differ. */
function kindOf(value: unknown): 'list' | 'object' | 'nothing' | 'value' {
	if (Array.isArray(value)) return 'list';
	if (value === null || value === undefined) return 'nothing';
	return typeof value === 'object' ? 'object' : 'value';
}

/** Says why one schema can't describe all of `files`, naming the first two that differ; undefined where it can. */
export function kindsDiffer(
	files: readonly { name: string; value: unknown }[]
): string | undefined {
	const [first] = files;
	const other = files.find((f) => kindOf(f.value) !== kindOf(first.value));
	return (
		other
		&& t('sharedSchema.kindsDiffer', {
			first: first.name,
			firstKind: kindOf(first.value),
			other: other.name,
			otherKind: kindOf(other.value)
		})
	);
}

/** Finds how much all of `names` share at their start. */
function sharedStart(names: readonly string[]): string {
	const [first] = names;
	let n = 0;
	while (n < first.length && names.every((name) => name[n] === first[n])) n++;
	return first.slice(0, n);
}

const reversed = (s: string) => [...s].reverse().join('');

/**
 * Finds what `names` share at their start and their end, without a number cut in two: `orders-2026-0`, of May
 * and June, would miss October.
 */
function sharedEnds(names: readonly string[]): { start: string; end: string } {
	const start = sharedStart(names).replace(/\d+$/, '');
	const rest = names.map((n) => reversed(n.slice(start.length)));
	return { start, end: reversed(sharedStart(rest)).replace(/^\d+/, '') };
}

/** Finds a pattern that matches `names`: what they share. Undefined where they share too little. */
export function patternOf(names: readonly string[]): string | undefined {
	const { start, end } = sharedEnds(names);
	return /\p{L}/u.test(start) && /\.[^.]+$/.test(end)
		? `${start}*${end}`
		: undefined;
}

/**
 * Names the schema of the files `names`, by what they share: `orders.schema.json` for `orders-2026-05.csv` and
 * `orders-2026-06.csv`. By their folder, `folder`, where they share no word.
 */
export function sharedSchemaName(
	names: readonly string[],
	folder: string
): string {
	const { start, end } = sharedEnds(names);
	const word = (s: string) => /\p{L}(?:.*[\p{L}\p{N}])?/u.exec(s)?.[0];
	const stem =
		word(start.replace(/[^\p{L}]+$/u, ''))
		?? word(end.includes('.') ? fileStem(end) : '')
		?? (folder || 'data');
	return `${stem}.schema.json`;
}

/** Holds an entry of an aui file's `files` that names a schema. */
export interface SchemaEntry {
	$: { match: string | string[]; schema: string };
}

/**
 * Gives the entry that names `schema`, a path from the files' folder, for the files `names`: by a pattern, where
 * they share one, and by their names. `also` lists which of the folder's other data files, `others`, the pattern
 * matches too.
 */
export function schemaEntries(
	names: readonly string[],
	others: readonly string[],
	schema: string
): { byPattern?: SchemaEntry; byName: SchemaEntry; also: string[] } {
	const match = patternOf(names);
	return {
		...(match !== undefined && { byPattern: { $: { match, schema } } }),
		byName: { $: { match: [...names], schema } },
		also:
			match === undefined ? [] : others.filter((n) => matchesName([match], n))
	};
}

/** Holds an entry to offer for an `aui.json`, and what writing it does. */
export interface EntryOffer {
	entry: SchemaEntry;
	/** Lists the files picked that it matches, and the folder's other data files that it does. */
	matches: string[];
	also: string[];
	/** Says that an entry with the same `match` is there: it gets the schema, and no other is added. */
	updates: boolean;
	/** Names the schema that entry has now, which this one replaces. */
	replaces?: string;
	/** Lists the files picked that an entry further down gives another schema: that one wins. */
	overruled: string[];
	/** Holds the file's text with the entry in it, the rest as written. */
	text: string;
}

const matchKey = (match: readonly string[]) => [...match].sort().join('\n');

/** Works out what writing `entry` into the aui file `text` does for the files `names`. */
function offerOf(
	entry: SchemaEntry,
	text: string,
	names: readonly string[],
	others: readonly string[]
): EntryOffer {
	const { schema } = entry.$;
	const match = matchOf(entry)!;
	const entries = entriesOf(readLoosely(text));
	const at = entries.findLastIndex((e) => {
		const m = matchOf(e);
		return m && matchKey(m) === matchKey(match);
	});
	const was = at < 0 ? undefined : schemaOf(entries[at]);
	const matches = names.filter((n) => matchesName(match, n));
	const written = withFileEntry(text, entry, at < 0 ? undefined : at);
	return {
		entry,
		matches,
		also: others.filter((n) => matchesName(match, n)),
		updates: at >= 0,
		...(was !== undefined && was !== schema && { replaces: was }),
		overruled: matches.filter(
			(n) => schemaInAui(written, n)?.written !== schema
		),
		text: written
	};
}

/**
 * Lists the entries that would have `schema`, a path from the files' folder, check the files `names`: by a
 * pattern first, and by their names where that matches other data files too, or there is none. Empty where the
 * folder's `aui.json`, `text`, names it for all of them already. Says instead why the file takes no entry.
 */
export function entryOffers(
	names: readonly string[],
	others: readonly string[],
	schema: string,
	text = ''
): EntryOffer[] | { refused: AuiUneditable } {
	const why = auiUneditable(text);
	if (why) return { refused: why };
	const root = readLoosely(text);
	const settings = isPlainObject(root) ? root[ROOT_KEY] : undefined;
	const { files } = fileSettings(root);
	if (
		(settings !== undefined && !isPlainObject(settings))
		|| (files !== undefined && !Array.isArray(files))
	)
		return { refused: { notObject: true } };
	if (names.every((n) => schemaInAui(text, n)?.written === schema)) return [];
	const { byPattern, byName, also } = schemaEntries(names, others, schema);
	return [
		...(byPattern ? [byPattern] : []),
		...(!byPattern || also.length ? [byName] : [])
	].map((entry) => offerOf(entry, text, names, others));
}
