// Finds the masks an aui file sets that hide nothing: a name no field has, a place that isn't there, a
// markdown block that is gone. Whoever wrote one believes the value is hidden, so nothing may drop it silently.
import { comparedTexts } from './as-shown';
import { matches, parsePattern, type AuiOptions, type Path } from './aui';
import type { UnknownName } from './closest-name';
import { isPlainObject } from './guards';
import { MarkdownDoc } from './markdown';
import { placeBlockOptions } from './markdown/markdown-options';
import { addedNames, unmatchedKeys } from './unmatched-keys';
import { openedText } from './values/mask';

/** Gives every place of `value` a mask can name: as maskValue walks it, texts that hold JSON opened. */
function* placesIn(value: unknown, path: Path, depth = 0): Generator<Path> {
	if (depth > 500) return;
	if (value instanceof MarkdownDoc) {
		yield* placeAndIn(value.frontMatter, [...path, 'frontMatter'], depth);
		for (const [i, b] of value.blocks.entries()) {
			const at = [...path, 'blocks', i];
			yield at;
			if (b.kind === 'data')
				yield* placeAndIn(b.value, [...at, 'value'], depth);
			else if (b.kind === 'table')
				yield* placeAndIn(b.rows, [...at, 'rows'], depth);
			else if (b.kind === 'text') yield [...at, 'text'];
		}
	} else if (Array.isArray(value))
		for (const [i, x] of value.entries())
			yield* placeAndIn(x, [...path, i], depth);
	else if (isPlainObject(value))
		for (const [k, x] of Object.entries(value))
			yield* placeAndIn(x, [...path, k], depth);
}

/** Gives a place and those inside what is there. */
function* placeAndIn(v: unknown, path: Path, depth: number): Generator<Path> {
	yield path;
	const opened = typeof v === 'string' ? openedText(v)?.parts : undefined;
	for (const x of opened ?? [v]) yield* placesIn(x, path, depth + 1);
}

/** Lists the markdown files in a document, each with the path it is at: itself, or the sides of a comparison. */
function markdownIn(value: unknown): [Path, MarkdownDoc][] {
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
	const files = markdownIn(doc);
	const unread = files.some(([, f]) =>
		f.blocks.some((b) => b.kind === 'embed')
	);
	const added = addedNames(auiOptions);
	const names = new Set<string>();
	const places: { pattern: string; segments: string[] }[] = [];
	for (const pattern of patterns) {
		const segments = parsePattern(pattern);
		if (!segments) names.add(pattern.trim());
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
	for (const path of placesIn(doc, [])) {
		if (!missing.size && !left.length) break;
		const last = path.at(-1);
		if (typeof last === 'string') missing.delete(last);
		const here = left.filter((p) => matches(p.segments, path));
		if (here.length)
			left = left.filter((p) => !here.some((h) => h.pattern === p.pattern));
	}
	const unused = [
		...(unread ? [] : missing),
		...new Set(left.map((p) => p.pattern))
	];
	return unused.map(
		(name) => unmatchedKeys([name], plain(doc), auiOptions)[0] ?? { name }
	);
}

/** Writes a pattern at the place of the markdown block it names, for each file that has the block; else as it is. */
function placedIn(
	pattern: string,
	files: readonly [Path, MarkdownDoc][]
): string[] {
	const out = files.flatMap(([at, f]) =>
		Object.keys(placeBlockOptions({ [pattern]: {} }, f, at)).filter(
			(k) => k !== pattern
		)
	);
	return out.length ? out : [pattern];
}

/** Gives a value whose fields a name can be close to: a markdown file's data. */
const plain = (value: unknown): unknown =>
	value instanceof MarkdownDoc
		? {
				frontMatter: value.frontMatter,
				blocks: value.blocks.map((b) => {
					if (b.kind === 'data') return { value: b.value };
					return b.kind === 'table' ? { rows: b.rows } : {};
				})
			}
		: value;
