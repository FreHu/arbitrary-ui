// Gives a data file's parts as data, for an agent or a pipe: what a JSONPath query selects (`select`),
// and what a search over every key and value finds, as the app's Find matches (`search`). Each
// with its path as shown in the app (`$.orders[2].total`) and the line of the file it's on.
import {
	layered,
	pathPattern,
	resolveOptions,
	selectQuery,
	type AuiOptions,
	type FieldOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { ShownTexts } from '@arbitrary-ui/core/infer/shown-texts';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { everyRowPath } from '@arbitrary-ui/viewer/render/view-edits';
import {
	lineStarts,
	locate,
	type TextReading
} from '@arbitrary-ui/core/infer/locate';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	markdownSection,
	matchOffset
} from '@arbitrary-ui/core/infer/markdown/markdown-sections';
import {
	masked,
	maskedMatches,
	placedOptions,
	queried
} from '@arbitrary-ui/core/infer/as-shown';
import type { Match } from '@arbitrary-ui/core/infer/jsonpath';
import {
	searchValues,
	type ValueHit,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { formatOf } from '@arbitrary-ui/viewer/source';
import type { DataInput } from './data-input';
import { queryMatches, readDocument, type ReadOptions } from './export-file';

export interface Selected {
	/** Holds where the value is, as a JSONPath that finds it alone. */
	path: string;
	/** Holds the line of the file it starts on, from 1; unset where the file's text doesn't hold it. */
	line?: number;
	/**
	 * Lists, in a markdown file, the headings it sits under, outermost first, the title left out
	 * (`3.4.2 › Fixed`); unset above the first heading.
	 */
	section?: string;
	value: unknown;
}

export interface Found {
	path: string;
	line?: number;
	/** Lists, in a markdown file, the headings the match sits under (see Selected). */
	section?: string;
	/** The match is a field's name, its first occurrence; `count` says how many times it occurs there. */
	key?: true;
	count?: number;
	/** The match is of the text the value shows as on the page, which the file doesn't hold: `text` is that. */
	shown?: true;
	/** Holds the value's text, or the part of a long one around its first match. */
	text: string;
	/** Holds where the matches are in `text`, as [start, end). */
	ranges: [number, number][];
	/** `text` starts after the value's start, or ends before its end. */
	cutStart?: true;
	cutEnd?: true;
	/** Lists, for a match of each word anywhere (`--words`), the paths of the row's values holding a word. */
	parts?: string[];
}

export interface SearchOptions extends ReadOptions {
	/** Limits the search to what this JSONPath query finds; unset, what the `select` option on `$` does. */
	select?: string;
	/** Caps the matches listed; past these only counted. */
	max: number;
	/** Says how values show, whose text matches too: the locale and time zone, else this machine's. */
	format?: FormatOptions;
}

/**
 * Reads the file as export reads it. `parts` gives what a query finds in it, on the values as read,
 * each masked by its path as the page carries it; no query, the whole file masked. A markdown
 * file's paths are its parts as the app walks them (`$.blocks[2].rows[0].day`).
 */
async function readValue(input: DataInput, o: ReadOptions) {
	const read = await readDocument(input, o);
	const { value } = read.parsed;
	const markdown = value instanceof MarkdownDoc;
	const { auiOptions } = read;
	return {
		name: read.name,
		auiOptions,
		optionsAt: optionsOf(placedOptions(value, auiOptions), read.schemaOptions),
		markdown,
		parts: (query: string | undefined, from: string): Match[] =>
			query === undefined
				? [{ value: queried(masked(value, auiOptions)), path: [] }]
				: maskedMatches(
						value,
						[],
						queryMatches(value, query, read.name, from),
						auiOptions
					),
		lineOf: lines(read.text, read.parsed, read.name, read.reading),
		sectionOf: (path: Path, hit?: ValueHit) => {
			if (!markdown) return undefined;
			const block = value.blocks[Number(path[1])];
			const offset =
				hit && path[2] === 'text' && block?.kind === 'text'
					? matchOffset(block.text, hit)
					: undefined;
			return markdownSection(value, path, offset);
		}
	};
}

/** Gives the options at a path of the file, a list's items as one, the file's over its schema's. */
const optionsOf =
	(auiOptions: AuiOptions, schemaOptions: AuiOptions | undefined) =>
	(path: Path): FieldOptions | undefined => {
		const at = everyRowPath(path);
		return at.length
			? layered(
					resolveOptions(schemaOptions, at),
					resolveOptions(auiOptions, at)
				)
			: layered(schemaOptions?.['$'], auiOptions['$']);
	};

/**
 * Finds the line of the file a path's value is on, from 1: where `near` (the match) first occurs inside
 * the value's text, else where the value starts. A plugin's file type is no text to count in.
 */
function lines(
	text: string,
	parsed: Parameters<typeof formatOf>[0],
	name: string,
	reading: TextReading
): (path: Path, near?: string) => number | undefined {
	if (fileTypeOf(name)) return () => undefined;
	const format = formatOf(parsed);
	let starts: number[] | undefined;
	return (path, near) => {
		const range = locate(text, path, format, reading);
		if (!range) return undefined;
		const inside = near ? text.slice(range.start, range.end).indexOf(near) : -1;
		const at = range.start + Math.max(0, inside);
		starts ??= lineStarts(text);
		let lo = 0;
		let hi = starts.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (starts[mid] <= at) lo = mid;
			else hi = mid - 1;
		}
		return lo + 1;
	};
}

/** Selects what `query` selects in the file, each match masked by its path, in the RFC's order. */
export async function selectFile(
	input: DataInput,
	query: string,
	o: ReadOptions
): Promise<Selected[]> {
	const read = await readValue(input, o);
	return read.parts(query, 'select').map((m) => ({
		path: pathPattern(m.path),
		...defined('line', read.lineOf(m.path)),
		...defined('section', read.sectionOf(m.path)),
		value: m.value
	}));
}

/**
 * Finds every key and value of the file matching `query`, as the app's Find matches them, in the
 * file's order: the first `max`, and how many there are. With a selection, only within what it
 * finds, each match still by its path in the file.
 */
export async function searchFile(
	input: DataInput,
	query: ValueQuery,
	o: SearchOptions
): Promise<{ found: Found[]; total: number }> {
	const read = await readValue(input, o);
	const select = o.select ?? selectQuery(read.auiOptions, read.markdown);
	const parts = read.parts(
		select,
		o.select === undefined ? '"$".select' : '--select'
	);
	const found: Found[] = [];
	let total = 0;
	for (const part of parts) {
		const r = searchValues(
			part.value,
			query,
			Math.max(0, o.max - found.length),
			() =>
				new ShownTexts(part.value, {
					format: o.format ?? {},
					optionsAt: (at) => read.optionsAt([...part.path, ...at])
				}).step()
		);
		total += r.total;
		for (const hit of firstOf(r.hits, o.max - found.length)) {
			const at = [...part.path, ...hit.path];
			found.push({
				...foundOf(
					hit,
					pathPattern(at),
					// A row's line is its first value's holding a word.
					hit.parts?.length
						? read.lineOf([...part.path, ...hit.parts[0]])
						: read.lineOf(at, matched(hit))
				),
				...defined('section', hit.key ? undefined : read.sectionOf(at, hit)),
				...defined(
					'parts',
					hit.parts?.map((p) => pathPattern([...part.path, ...p]))
				)
			});
		}
	}
	return { found, total };
}

/** Keeps `max` of the matches listed, the field names among them first: there are few, and one is most often what was looked for. */
function firstOf(hits: ValueHit[], max: number): ValueHit[] {
	let values = max - hits.filter((h) => h.key).length;
	return hits.filter((h) => h.key || values-- > 0).slice(0, Math.max(0, max));
}

/** Returns the first match's text, to find its line inside a long value. */
const matched = (hit: ValueHit) =>
	hit.ranges[0] && hit.text.slice(hit.ranges[0][0], hit.ranges[0][1]);

function foundOf(hit: ValueHit, path: string, line: number | undefined): Found {
	return {
		path,
		...defined('line', line),
		...(hit.key && { key: true as const, count: hit.count }),
		...(hit.shown && { shown: true as const }),
		text: hit.text,
		ranges: hit.ranges,
		...(hit.cutStart && { cutStart: true as const }),
		...(hit.cutEnd && { cutEnd: true as const })
	};
}

const defined = <K extends string, V>(key: K, value: V | undefined) =>
	(value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>;
