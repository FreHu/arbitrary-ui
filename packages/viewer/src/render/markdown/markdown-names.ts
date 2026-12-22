import type { Path } from '@arbitrary-ui/core/infer/aui';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	markdownPartAt,
	markdownSection,
	matchOffset,
	SECTION_SEPARATOR
} from '@arbitrary-ui/core/infer/markdown/markdown-sections';

/** Lists the languages that are formats, named in capitals as formats are: `sql` is SQL. */
const FORMATS = new Set([
	'csv',
	'css',
	'html',
	'ini',
	'json',
	'json5',
	'jsonc',
	'sql',
	'toml',
	'tsv',
	'xml',
	'yaml',
	'yml'
]);

const languageName = (lang: string) =>
	FORMATS.has(lang.toLowerCase()) ? lang.toUpperCase() : lang;

/**
 * Names a place in a markdown file for a reader: the headings it sits under, then what it is
 * there (a fenced block's language, a table row's place and field, each by `segment`):
 * "10:49:37 · clone test ticket › SQL". Undefined above the first heading and in the front matter,
 * where the path's own labels name it. `offset` is where in a text block's text, for a path to
 * the whole block.
 */
export function markdownPlaceName(
	doc: MarkdownDoc,
	path: Path,
	segment: (p: string | number, at: Path) => string,
	offset?: number
): string | undefined {
	const section = markdownSection(doc, path, offset);
	if (section === undefined) return undefined;
	const more: string[] = [];
	if (path[2] === 'rows')
		path
			.slice(3)
			.forEach((p, i) => more.push(segment(p, path.slice(0, 4 + i))));
	else {
		const part = markdownPartAt(doc, path, offset);
		if (part?.lang) more.push(languageName(part.lang));
	}
	return [section, ...more].join(SECTION_SEPARATOR);
}

/** Describes a search's match, as far as its name needs. */
interface NamedHit {
	path: Path;
	key?: true;
	text: string;
	ranges: [number, number][];
	cutStart?: boolean;
}

/**
 * Names where a match is in a file the document embeds: the headings over the embed, the file's name, then
 * the place in it ("Timings › steps.csv › Item 2 › Took"). `segment` takes paths in the document.
 */
export function embeddedHitName(
	doc: MarkdownDoc,
	hit: NamedHit,
	embed: { file: string; value: unknown },
	segment: (p: string | number, at: Path) => string
): string {
	const under = hit.path.slice(0, 3);
	const inside = hit.path.slice(3);
	const inFile = (p: string | number, at: Path) =>
		segment(p, [...under, ...at]);
	// Text above the file's first heading: its name says where that is.
	const above =
		embed.value instanceof MarkdownDoc && !hit.key && inside[0] === 'blocks';
	const place =
		markdownHitName(embed.value, { ...hit, path: inside }, inFile)
		?? (above
			? undefined
			: inside
					.map((p, i) => inFile(p, inside.slice(0, i + 1)))
					.join(SECTION_SEPARATOR));
	return [markdownSection(doc, under), baseName(embed.file), place]
		.filter(Boolean)
		.join(SECTION_SEPARATOR);
}

/** Names where a search's match is in a markdown file (see markdownPlaceName). */
export function markdownHitName(
	doc: unknown,
	hit: NamedHit,
	segment: (p: string | number, at: Path) => string
): string | undefined {
	if (!(doc instanceof MarkdownDoc) || hit.key) return undefined;
	const { path } = hit;
	const block = doc.blocks[Number(path[1])];
	const offset =
		path[0] === 'blocks' && path[2] === 'text' && block?.kind === 'text'
			? matchOffset(block.text, hit)
			: undefined;
	return markdownPlaceName(doc, path, segment, offset);
}
