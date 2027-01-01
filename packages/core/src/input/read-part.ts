// Reads one of several files opened together into a value: all of it, or what the document they make holds of it.
import type { AuiOptions, PartPlace } from '../infer/aui';
import { jsonDuplicates, type DuplicateKey } from '../infer/duplicates';
import { readerKindOf } from '../infer/file-names';
import { androidStrings } from '../infer/formats/android-strings';
import {
	parseDelimited,
	readsAsProse,
	tableOptions,
	type ReadOptions
} from '../infer/formats/csv';
import { readToken, type Token } from '../infer/formats/token';
import { readYaml, yamlComments } from '../infer/formats/yaml';
import { parseJson } from '../infer/json';
import {
	parseResponse,
	readTomlText,
	readXml,
	withTextsRead,
	type Parsed
} from '../infer/wire';
import { t } from '../i18n/language.svelte';
import { fileTypeOf } from '../plugins';
import type { InputFile } from './combine';
import { own } from '../infer/record';

/** Tells whether a plugin's text file is read as text for its value kinds to recognize. */
export function isTextType(name: string) {
	const type = fileTypeOf(name);
	return !!type && !type.document;
}

/** Holds a file parsed. */
export interface ParsedFile {
	value: unknown;
	/** Marks one that isn't JSON, so it is written into a combined document as JSON rather than as is. */
	converted?: boolean;
	/** Holds the options its text states (Parsed.comments). */
	comments?: AuiOptions;
	/** Lists the keys its text writes more than once in one object: only the last is in `value`. */
	duplicates?: DuplicateKey[];
	/** Says what the token it is stands for, where it is one (readToken). */
	token?: Token;
}

const pickRead = ({ value, comments, duplicates }: Parsed) => ({
	value,
	comments,
	duplicates
});

/**
 * Parses JSON, or a file whose name says no format: as JSON, else as the page reads the file alone (a token, a
 * guard before the JSON, a table in a `.txt`). One that is only text there isn't data: JSON's error says why.
 */
function parseUnnamed(f: InputFile, reading: ReadOptions): ParsedFile {
	if (!f.fromBytes && readToken(f.text)) return readAsPage(f, reading);
	try {
		const value = parseJson(f.text);
		return { value, duplicates: jsonDuplicates(f.text, value) };
	} catch (e) {
		if (f.fromBytes) throw e;
		const read = readAsPage(f, reading);
		if (typeof read.value === 'string') throw e;
		return read;
	}
}

/** Reads a file as the page reads it alone. */
function readAsPage(f: InputFile, reading: ReadOptions): ParsedFile {
	const read = parseResponse(f.text, f.name, reading);
	return { ...pickRead(read), converted: true, token: read.token };
}

/** Parses a file into a value, with what its text states about how it shows, its texts read as it is stated to write them. */
export function parseFile(f: InputFile, reading: ReadOptions = {}): ParsedFile {
	const read = parseTyped(f, reading);
	// A file read from its bytes holds what its format types; a table's cells are read already.
	if (f.fromBytes || readerKindOf(f.name) === 'delimited' || read.token)
		return read;
	const xml = readerKindOf(f.name) === 'xml';
	const texts = withTextsRead({ ...read, xml }, reading);
	return texts.value === read.value && texts.comments === read.comments
		? read
		: {
				...read,
				value: texts.value,
				comments: texts.comments,
				converted: true
			};
}

/** Parses a file by its format alone. */
function parseTyped(f: InputFile, reading: ReadOptions): ParsedFile {
	const kind = f.fromBytes ? undefined : readerKindOf(f.name);
	if (kind === 'markdown') throw new Error(t('wire.markdownAlone'));
	if (!f.fromBytes && isTextType(f.name))
		return { value: f.text, converted: true };
	switch (kind) {
		case 'yaml':
			return {
				...readYaml(f.text),
				converted: true,
				comments: f.text.includes('#') ? yamlComments(f.text) : undefined
			};
		case 'delimited': {
			const read = parseDelimited(f.text, reading);
			return {
				value: read.rows,
				converted: true,
				comments: tableOptions([], read, readsAsProse)
			};
		}
		case 'xml':
			return { ...pickRead(readXml(f.text, reading)), converted: true };
		case 'log':
			return { ...pickRead(parseResponse(f.text)), converted: true };
		case 'toml':
			return { ...pickRead(readTomlText(f.text)), converted: true };
		case 'json':
		case undefined:
			return parseUnnamed(f, reading);
		default:
			// Every reader has its case: a kind added without one is a type error here, not a file
			// read as JSON and skipped with JSON's error.
			return kind satisfies never;
	}
}

/** Reads what a file holds for its place in the document: all of it, what is under its language's key, or its texts. */
export function readPart(f: InputFile, place: PartPlace): unknown {
	if (place.android) return androidStrings(f.text)?.texts ?? {};
	const { value } = parseFile(f);
	return place.root === undefined
		? value
		: (own(value as Record<string, unknown>, place.root) ?? {});
}
