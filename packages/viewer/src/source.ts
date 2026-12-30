import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { readPath } from '@arbitrary-ui/core/infer/formats/normalize';
import {
	locate,
	type TextFormat,
	type TextRange,
	type TextReading
} from '@arbitrary-ui/core/infer/locate';
import {
	isPlainJson,
	parseResponse,
	type Parsed
} from '@arbitrary-ui/core/infer/wire';
import type { DocSource } from './render/doc-source';
import type { DocumentText } from './render/context';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type {
	CsvProblems,
	ReadOptions
} from '@arbitrary-ui/core/infer/formats/csv';
import {
	complexityOf,
	type Complexity
} from '@arbitrary-ui/core/infer/formats/too-complex';

/** Holds a document's text read the same for every host, for the viewer. */
export interface ReadText {
	/** Holds the parse itself, for what a host asks of it besides (a CSV's separator). */
	parsed: Parsed;
	value: unknown;
	/** Holds the options the text states itself (see Parsed.comments): comments, a table's headings and decimals. */
	comments?: AuiOptions;
	textFormat: TextFormat;
	/** Holds the text itself, when the value is just that text read as JSON: the schema check copies it instead. */
	source?: DocSource;
	/** Lists the keys written more than once in an object of the text: the value holds the last of each. */
	duplicates?: DuplicateKey[];
	/** Holds what in a CSV's text a reader should be told about (Parsed.csvProblems). */
	csvProblems?: CsvProblems;
	/** Lists the records of a JSON-lines log that stop partway (Parsed.cutLines). */
	cutLines?: Parsed['cutLines'];
	/** Holds the text itself and how it was read, for what shows a value as written (Preview's `text`). */
	text?: DocumentText;
	/** Marks a markdown file shown as its text: reading it would take too long (markdownCheck). */
	markdownAsText?: boolean;
	/** Marks a file shown as its text because the parser gave up on it, and says how it is too complex. */
	tooComplex?: Complexity;
}

/**
 * Reads a text as its text alone, saying why: a markdown text too slow to read on the page
 * (markdownCheck), or, given `complexity`, a file too complex for its parser.
 */
export function readAsText(text: string, complexity?: Complexity): ReadText {
	const comments: AuiOptions = { $: { format: 'text' } };
	return {
		parsed: { value: text, comments },
		value: text,
		comments,
		textFormat: 'json',
		...(complexity ? { tooComplex: complexity } : { markdownAsText: true })
	};
}

/**
 * Reads a document's text for every host to show: as `readText` does, except a markdown text found
 * `slow` to lay out, and a file too complex for its parser, read as their text, saying why. Throws
 * where the text doesn't parse.
 */
export function readDocument(
	text: string,
	name: string | undefined,
	options: ReadOptions | undefined,
	slow: boolean
): ReadText {
	if (slow) return readAsText(text);
	try {
		return readText(text, name, options);
	} catch (e) {
		const complexity = complexityOf(e);
		if (complexity) return readAsText(text, complexity);
		throw e;
	}
}

/** Reads `text` (named `name`, when it has a name), a table's cells as `options` say; throws where it doesn't parse. */
export function readText(
	text: string,
	name?: string,
	options?: ReadOptions
): ReadText {
	const r = parseResponse(text, name, options);
	const textFormat = formatOf(r);
	return {
		parsed: r,
		value: r.value,
		comments: r.comments,
		textFormat,
		source: isPlainJson(r) ? { text } : undefined,
		duplicates: r.duplicates,
		csvProblems: r.csvProblems,
		cutLines: r.cutLines,
		text: { text, format: textFormat }
	};
}

/** Returns what a parse read the text as: the format `locate` and `pathAt` need to map values to text. */
export function formatOf(r: Parsed): TextFormat {
	if (r.markdown) return 'markdown';
	if (r.yaml) return 'yaml';
	if (r.toml) return 'toml';
	if (r.xml) return 'xml';
	if (r.csv) return 'csv';
	if (r.token) return 'jwt';
	if (r.log) return r.log === 'json' ? 'ndjson' : 'log';
	return 'json';
}

/**
 * Reads an Alt+click on a rendered value (`data-path`): its path in `value`, the document as read, and
 * where that sits in the text, if anywhere (a converted column's values aren't in it). The preview
 * shows `value` unwrapped (normalize), so its paths are turned back into the document's (readPath).
 * Undefined for any other click.
 */
export function altClickedValue(
	e: MouseEvent,
	text: string,
	format: TextFormat,
	value: unknown,
	reading: TextReading = {}
): { path: Path; range: TextRange | undefined } | undefined {
	if (!e.altKey) return undefined;
	return valueAt(e.target as Element, text, format, value, reading);
}

/**
 * Reads the rendered value (`data-path`) `el` is in, as altClickedValue does for a click: Alt+Enter on
 * a table's cursor cell or a value's link reads it this way.
 */
export function valueAt(
	el: Element,
	text: string,
	format: TextFormat,
	value: unknown,
	reading: TextReading = {}
): { path: Path; range: TextRange | undefined } | undefined {
	const at = el.closest<HTMLElement>('[data-path]');
	if (!at?.dataset.path) return undefined;
	const shown = JSON.parse(at.dataset.path) as Path;
	const path = readPath(value, listedPath(at, shown));
	return { path, range: locate(text, path, format, reading) };
}

/**
 * Turns a path in the list several matches of the select option show as into the path in the
 * document: its first step is the match's place in the list (the preview's `data-listed`).
 */
function listedPath(at: Element, path: Path): Path {
	const listed = at.closest<HTMLElement>('[data-listed]')?.dataset.listed;
	if (!listed || typeof path[0] !== 'number') return path;
	const match = (JSON.parse(listed) as Path[])[path[0]];
	return match ? [...match, ...path.slice(1)] : path;
}
