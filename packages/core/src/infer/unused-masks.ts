// Finds the masks an aui file sets that hide nothing: a name no field has, a place that isn't there, a
// markdown block that is gone. Whoever wrote one believes the value is hidden, so nothing may drop it silently.
import { comparedTexts } from './as-shown';
import {
	bareName,
	matches,
	nameAt,
	parsePattern,
	type AuiOptions,
	type Path
} from './aui';
import type { UnknownName } from './closest-name';
import { isPlainObject } from './guards';
import { MarkdownDoc } from './markdown';
import { placeBlockOptions } from './markdown/markdown-options';
import {
	addedNames,
	markdownIn,
	placesIn,
	unmatchedKeys
} from './unmatched-keys';

/** Lists the markdown files in a document, each with the path it is at: itself, or the sides of a comparison. */
export function markdownFiles(value: unknown): [Path, MarkdownDoc][] {
	if (value instanceof MarkdownDoc) return [[[], value]];
	if (!isPlainObject(value)) return [];
	return Object.entries(value).flatMap(([k, v]): [Path, MarkdownDoc][] =>
		v instanceof MarkdownDoc ? [[[k], v]] : []
	);
}

/**
 * Gives a markdown document with the files it embeds in their places, for the masks that reach into them.
 * `valueAt` gives what the file at `path` holds, embedded by the block at `i`; undefined leaves the embed.
 */
export const withFilesRead = (
	doc: MarkdownDoc,
	valueAt: (i: number, path: string) => unknown
): MarkdownDoc =>
	new MarkdownDoc(
		doc.frontMatter,
		doc.blocks.map((b, i) => {
			if (b.kind !== 'embed') return b;
			const value = valueAt(i, b.path);
			return value === undefined
				? b
				: { kind: 'data', lang: '', name: b.name, value };
		})
	);

/**
 * Lists the patterns among `patterns`, each a mask's, that match no place in `value`, with the closest field.
 * One on a column the options add (`auiOptions`) masks that. What a file embedded in markdown and not read
 * into its place holds can't be told: a field's name then counts as matched, as does a place in that block.
 */
export function unusedMasks(
	patterns: Iterable<string>,
	value: unknown,
	auiOptions: AuiOptions
): UnknownName[] {
	const doc = comparedTexts(value, auiOptions) ?? value;
	const unused = reachingNothing(patterns, doc, auiOptions);
	if (!unused.length) return [];
	const named = new Map(
		unmatchedKeys(unused, doc, auiOptions).map((k) => [k.name, k])
	);
	return unused.map((name) => named.get(name) ?? { name });
}

/** Lists the patterns among `patterns` that match no place in `doc`, texts compared read (comparedTexts), as unusedMasks does. */
export function reachingNothing(
	patterns: Iterable<string>,
	doc: unknown,
	auiOptions: AuiOptions
): string[] {
	const files = markdownFiles(doc);
	const unread = files.some(([, f]) =>
		f.blocks.some((b) => b.kind === 'embed')
	);
	const added = addedNames(auiOptions);
	const names = new Set<string>();
	const places: { pattern: string; segments: string[] }[] = [];
	for (const pattern of patterns) {
		const segments = parsePattern(pattern);
		if (!segments) names.add(bareName(pattern)!.name);
		else if (segments.length && !added.has(segments.at(-1)!))
			for (const placed of placedIn(pattern, files))
				places.push({ pattern, segments: parsePattern(placed)! });
	}
	const intoEmbed = (s: readonly string[]) =>
		files.some(
			([at, f]) =>
				at.every((k, i) => s[i] === '*' || s[i] === String(k))
				&& s[at.length] === 'blocks'
				&& f.blocks[Number(s[at.length + 1])]?.kind === 'embed'
		);
	const found = new Set<string>([
		...added,
		...places.flatMap((p) => (intoEmbed(p.segments) ? [p.pattern] : []))
	]);
	let left = places.filter((p) => !found.has(p.pattern));
	const missing = new Set([...names].filter((n) => !found.has(n)));
	const markdownAt = markdownIn(doc);
	for (const path of placesIn(doc, [])) {
		if (!missing.size && !left.length) break;
		const name = nameAt(path, markdownAt);
		if (name !== undefined) missing.delete(name);
		const here = left.filter((p) => matches(p.segments, path));
		if (here.length)
			left = left.filter((p) => !here.some((h) => h.pattern === p.pattern));
	}
	return [...(unread ? [] : missing), ...new Set(left.map((p) => p.pattern))];
}

/**
 * Writes a pattern at the place of the markdown block it names, for each file that has the block; else as it is. A
 * block of a markdown file inside another goes by the name of both: `$.blocks.part.blocks.sales`.
 */
export function placedIn(
	pattern: string,
	files: readonly [Path, MarkdownDoc][]
): string[] {
	const out = files.flatMap(([at, f]) =>
		Object.keys(placeBlockOptions({ [pattern]: {} }, f, at))
			.filter((k) => k !== pattern)
			.flatMap((placed) => placedIn(placed, markdownInside(f, at)))
	);
	return out.length ? out : [pattern];
}

/** Lists the markdown files read into their places in one at `at`. */
const markdownInside = (doc: MarkdownDoc, at: Path): [Path, MarkdownDoc][] =>
	doc.blocks.flatMap((b, i): [Path, MarkdownDoc][] =>
		b.kind === 'data' && b.value instanceof MarkdownDoc
			? [[[...at, 'blocks', i, 'value'], b.value]]
			: []
	);
