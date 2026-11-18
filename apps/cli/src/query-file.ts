// A data file's parts as data, for an agent or a pipe: what a JSONPath query selects (`select`),
// and what a search over every key and value finds, as the app's Find matches (`search`). Each
// with its path as the app writes it (`$.orders[2].total`) and the line of the file it's on.
import {
	pathPattern,
	type Hints,
	type Path
} from '@arbitrary-ui/core/infer/hints';
import { locate } from '@arbitrary-ui/core/infer/locate';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	markdownSection,
	matchOffset
} from '@arbitrary-ui/core/infer/markdown-sections';
import { maskValue } from '@arbitrary-ui/core/infer/mask';
import {
	searchValues,
	type ValueHit,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { formatOf } from '@arbitrary-ui/viewer/source';
import { queryMatches, readDocument, type ReadOptions } from './export-file';

export interface Selected {
	/** Where the value is, as a JSONPath that finds it alone. */
	path: string;
	/** The line of the file it starts on, from 1; unset where the file's text doesn't hold it. */
	line?: number;
	/**
	 * In a markdown file, the headings it sits under, outermost first, the title left out
	 * (`3.4.2 › Fixed`); unset above the first heading.
	 */
	section?: string;
	value: unknown;
}

export interface Found {
	path: string;
	line?: number;
	/** In a markdown file, the headings the match sits under (see Selected). */
	section?: string;
	/** The match is a field's name, its first occurrence; `count` says how many times it occurs there. */
	key?: true;
	count?: number;
	/** The value's text, or the part of a long one around its first match. */
	text: string;
	/** Where the matches are in `text`, as [start, end). */
	ranges: [number, number][];
	/** `text` starts after the value's start, or ends before its end. */
	cutStart?: true;
	cutEnd?: true;
}

export interface SearchOptions extends ReadOptions {
	/** Search only what this JSONPath query finds; unset, what the `select` hint on `$` does. */
	select?: string;
	/** Matches listed; past these only counted. */
	max: number;
}

/**
 * The file read as export reads it, masked by its hints as the page carries it. A markdown file is
 * its parts as the app walks them (`$.blocks[2].rows[0].day`), a plain object a query can reach.
 */
async function readValue(path: string, o: ReadOptions) {
	const read = await readDocument(path, o);
	const { value } = read.parsed;
	const markdown = value instanceof MarkdownDoc;
	return {
		name: read.name,
		hints: read.hints,
		markdown,
		value: maskValue(markdown ? { ...value } : value, read.hints),
		lineOf: lines(read.text, read.parsed, read.name),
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

/**
 * The line of the file a path's value is on, from 1: where `near` (the match) first occurs inside
 * the value's text, else where the value starts. A plugin's file type is no text to count in.
 */
function lines(
	text: string,
	parsed: Parameters<typeof formatOf>[0],
	name: string
): (path: Path, near?: string) => number | undefined {
	if (fileTypeOf(name)) return () => undefined;
	const format = formatOf(parsed);
	let starts: number[] | undefined;
	return (path, near) => {
		const range = locate(text, path, format);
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

function lineStarts(text: string): number[] {
	const out = [0];
	for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1))
		out.push(i + 1);
	return out;
}

/** What `query` selects in the file, each match masked by its path, in the RFC's order. */
export async function selectFile(
	path: string,
	query: string,
	o: ReadOptions
): Promise<Selected[]> {
	const read = await readValue(path, o);
	return queryMatches(read.value, query, read.name, 'select').map((m) => ({
		path: pathPattern(m.path),
		...defined('line', read.lineOf(m.path)),
		...defined('section', read.sectionOf(m.path)),
		value: m.value
	}));
}

/**
 * Every key and value of the file matching `query`, as the app's Find matches them, in the
 * file's order: the first `max`, and how many there are. With a selection, only within what it
 * finds, each match still by its path in the file.
 */
export async function searchFile(
	path: string,
	query: ValueQuery,
	o: SearchOptions
): Promise<{ found: Found[]; total: number }> {
	const read = await readValue(path, o);
	// The app selects by the hint only in data: a markdown file shows whole.
	const select =
		o.select ?? (read.markdown ? undefined : selectHint(read.hints));
	const parts = select
		? queryMatches(
				read.value,
				select,
				read.name,
				o.select === undefined ? '"$".select' : '--select'
			)
		: [{ value: read.value, path: [] as Path }];
	const found: Found[] = [];
	let total = 0;
	for (const part of parts) {
		const r = searchValues(
			part.value,
			query,
			Math.max(0, o.max - found.length)
		);
		total += r.total;
		for (const hit of r.hits) {
			const at = [...part.path, ...hit.path];
			found.push({
				...foundOf(hit, pathPattern(at), read.lineOf(at, matched(hit))),
				...defined('section', hit.key ? undefined : read.sectionOf(at, hit))
			});
		}
	}
	return { found, total };
}

const selectHint = (hints: Hints) => hints.$?.select?.trim() || undefined;

/** The first match's text, to find its line inside a long value. */
const matched = (hit: ValueHit) =>
	hit.ranges[0] && hit.text.slice(hit.ranges[0][0], hit.ranges[0][1]);

function foundOf(hit: ValueHit, path: string, line: number | undefined): Found {
	return {
		path,
		...defined('line', line),
		...(hit.key && { key: true as const, count: hit.count }),
		text: hit.text,
		ranges: hit.ranges,
		...(hit.cutStart && { cutStart: true as const }),
		...(hit.cutEnd && { cutEnd: true as const })
	};
}

const defined = <K extends string, V>(key: K, value: V | undefined) =>
	(value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>;
