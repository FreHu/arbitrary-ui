// Gives a data file's parts as data, for an agent or a pipe: what a JSONPath query selects (`select`),
// and what a search over every key and value finds, as the app's Find matches (`search`). Each
// with its path as shown in the app (`$.orders[2].total`) and the line of the file it's on.
import { join } from 'node:path';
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
	holdsMasked,
	masked,
	maskedMatches,
	placedOptions,
	queried
} from '@arbitrary-ui/core/infer/as-shown';
import { placeCellLooks } from '@arbitrary-ui/core/infer/place-cell-looks';
import type { Match } from '@arbitrary-ui/core/infer/jsonpath';
import {
	searchValues,
	type ValueHit,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { formatOf } from '@arbitrary-ui/viewer/source';
import { opensWithHeading } from '@arbitrary-ui/viewer/render/markdown/markdown-contents';
import { bytesOf, folderOfInput, type DataInput } from './data-input';
import { withEmbeds } from './embedded-files';
import {
	maskWarnings,
	queryMatches,
	readDocument,
	type ReadOptions
} from './export-file';
import { textIn } from '@arbitrary-ui/core/input/text-in';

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
	/** Says where in an embedded file the match is; `path`, `line` and `section` are then the embed's place in this file. */
	embed?: FoundInEmbed;
	/** Lists, for a match of each word anywhere (`--words`), the paths of the row's values holding a word. */
	parts?: string[];
}

/** Places a match in a file the markdown file embeds. */
export interface FoundInEmbed {
	/** Holds the embedded file, from the markdown file's folder, as the link writes it. */
	file: string;
	/** Holds the match's path in that file, which `select` on it takes. */
	path: string;
	/** Holds the line of that file it is on. */
	line?: number;
	/** Lists the headings of an embedded markdown file it sits under. */
	section?: string;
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
 * Reads the file as export reads it. `parts` gives what a query finds in it, on the values as masked,
 * each as the page carries it; no query, the whole file masked. A markdown
 * file's paths are its parts as the app walks them (`$.blocks[2].rows[0].day`).
 */
async function readValue(input: DataInput, o: ReadOptions) {
	const read = await readDocument(input, o);
	const { value } = read.parsed;
	const markdown = value instanceof MarkdownDoc;
	const { auiOptions } = read;
	// What the file shows of a cell matches a search too: 6.7%, (30).
	placeCellLooks(value, [], read.schemaOptions, auiOptions);
	return {
		name: read.name,
		warnings: read.warnings,
		own: read.own,
		value,
		auiOptions,
		ownOptions: read.ownOptions,
		schemaOptions: read.schemaOptions,
		optionsAt: optionsOf(placedOptions(value, auiOptions), read.schemaOptions),
		markdown,
		masks: holdsMasked(value, auiOptions),
		parts: (query: string | undefined, from: string): Match[] =>
			query === undefined
				? [{ value: queried(masked(value, auiOptions)), path: [] }]
				: maskedMatches(
						value,
						[],
						queryMatches(value, query, read.name, from, auiOptions),
						auiOptions
					),
		lineOf: lines(read.text, read.parsed, read.name, read.reading),
		// The headings are in what a mask on the whole file hides.
		sectionOf: (path: Path, hit?: ValueHit) =>
			auiOptions.$?.mask ? undefined : sectionIn(value, path, hit)
	};
}

/** Lists the headings a path of a markdown file sits under; none in any other file. */
function sectionIn(value: unknown, path: Path, hit?: ValueHit) {
	if (!(value instanceof MarkdownDoc)) return undefined;
	const block = value.blocks[Number(path[1])];
	const offset =
		hit && path[2] === 'text' && block?.kind === 'text'
			? matchOffset(block.text, hit)
			: undefined;
	return markdownSection(value, path, offset);
}

/**
 * Reads the files a markdown file embeds for the search: the document with each in its embed's place, how
 * its values show there, and where in its own file a match is.
 */
async function searchedEmbeds(
	input: DataInput,
	{
		value,
		auiOptions,
		ownOptions,
		schemaOptions,
		own
	}: Awaited<ReturnType<typeof readValue>>,
	o: SearchOptions
) {
	const dir = folderOfInput(input);
	const read = await withEmbeds(value, dir, {
		own: textIn(bytesOf(input)),
		locale: o.format?.locale ?? o.language,
		language: o.language,
		around: { auiOptions, ownOptions }
	});
	const options = { ...placedOptions(value, auiOptions), ...read.auiOptions };
	const shown = masked(read.value, options);
	if (!(shown instanceof MarkdownDoc)) return undefined;
	const { frontMatter, blocks } = shown;
	const embeds = new Map(
		(value as MarkdownDoc).blocks.flatMap((b, i) =>
			b.kind === 'embed' ? [[i, b] as const] : []
		)
	);
	const lineOfFile = new Map<string, Promise<ReturnType<typeof lines>>>();
	const linesOf = (file: string) => {
		let of = lineOfFile.get(file);
		if (!of) {
			// What is wrong with it was said as its values were read (withEmbeds).
			of = readDocument(join(dir ?? '', file), { ...o, quiet: true }).then(
				(r) => lines(r.text, r.parsed, r.name, r.reading),
				() => () => undefined
			);
			lineOfFile.set(file, of);
		}
		return of;
	};
	return {
		warnings: [
			...read.warnings,
			...own.flatMap(({ from, text }) =>
				maskWarnings(from, text, read.value, auiOptions)
			)
		],
		masks: read.hidden.any || holdsMasked(read.value, options),
		optionsAt: optionsOf(options, { ...read.schemaOptions, ...schemaOptions }),
		part: {
			path: [],
			value: {
				frontMatter,
				blocks: blocks.map((b, i) => {
					const embed = embeds.get(i);
					if (!embed) return b;
					const file = b.kind === 'data' ? { value: b.value } : undefined;
					// A markdown file's own first heading shows in place of the caption.
					const titled =
						file?.value instanceof MarkdownDoc && opensWithHeading(file.value);
					return {
						kind: 'embed',
						...(!titled && { caption: embed.caption }),
						...file
					};
				})
			}
		},
		/** Places a match in the embedded file it is in; undefined for one in the document's own text. */
		async placeOf(hit: ValueHit): Promise<FoundInEmbed | undefined> {
			// A block matched by its words is in the file its last one is in.
			const at =
				hit.path.length === 2 ? (hit.parts?.at(-1) ?? hit.path) : hit.path;
			const i = Number(at[1]);
			const embed = embeds.get(i);
			if (!embed || at[2] !== 'value') return undefined;
			const inside = hit.path.slice(3);
			const first = hit.parts?.find((p) => p[2] === 'value')?.slice(3);
			const lineOf = await linesOf(embed.path);
			const block = blocks[i];
			return {
				file: embed.path,
				path: pathPattern(inside),
				...defined(
					'line',
					first ? lineOf(first) : lineOf(inside, matched(hit))
				),
				...defined(
					'section',
					hit.key || block.kind !== 'data'
						? undefined
						: sectionIn(block.value, inside, hit)
				)
			};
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
): Promise<{ matches: Selected[]; warnings: string[] }> {
	const read = await readValue(input, o);
	return {
		matches: read.parts(query, 'select').map((m) => ({
			path: pathPattern(m.path),
			...defined('line', read.lineOf(m.path)),
			...defined('section', read.sectionOf(m.path)),
			value: m.value
		})),
		warnings: read.warnings
	};
}

/**
 * Finds every key and value of the file matching `query`, as the app's Find matches them, in the
 * file's order: the first `max`, and how many there are. With a selection, only within what it
 * finds, each match still by its path in the file. With none, the files a markdown file embeds are
 * searched too; `warnings` say which couldn't be.
 */
export async function searchFile(
	input: DataInput,
	query: ValueQuery,
	o: SearchOptions
): Promise<{
	found: Found[];
	total: number;
	/** Says masks cover some of the values, of which only the mask is searched. */
	masks: boolean;
	warnings: string[];
}> {
	const read = await readValue(input, o);
	const select = o.select ?? selectQuery(read.auiOptions, read.markdown);
	const embeds =
		select === undefined && read.markdown
			? await searchedEmbeds(input, read, o)
			: undefined;
	const parts: Match[] = embeds
		? [embeds.part]
		: read.parts(select, o.select === undefined ? '"$".select' : '--select');
	const { optionsAt } = embeds ?? read;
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
					optionsAt: (at) => optionsAt([...part.path, ...at])
				}).step()
		);
		total += r.total;
		for (const hit of firstOf(r.hits, o.max - found.length)) {
			const at = [...part.path, ...hit.path];
			const embed = await embeds?.placeOf(hit);
			// A row's line is its first value's holding a word.
			const first = hit.parts?.[0];
			let line: number | undefined;
			// What an embed shows is in another file: the embed's own line.
			if (embed || at[2] === 'caption') line = read.lineOf(at.slice(0, 2));
			else if (first) line = read.lineOf([...part.path, ...first]);
			else line = read.lineOf(at, matched(hit));
			found.push({
				...foundOf(hit, pathPattern(at), line),
				...defined(
					'section',
					hit.key && !embed ? undefined : read.sectionOf(at, hit)
				),
				...defined('embed', embed),
				...defined(
					'parts',
					hit.parts?.map((p) => pathPattern([...part.path, ...p]))
				)
			});
		}
	}
	return {
		found,
		total,
		masks: read.masks || !!embeds?.masks,
		warnings: [...new Set([...read.warnings, ...(embeds?.warnings ?? [])])]
	};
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
