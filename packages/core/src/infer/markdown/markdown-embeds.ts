// Finds the links in a markdown file that show another file's data in place: `[Timings](timings.csv "embed")`,
// alone in its paragraph. The title is what marks it: GitHub and every other viewer keep it a working link,
// the title only a tooltip there. Reading the file it names is the viewer's, through its host.
import { rootPattern, type AuiOptions, type Path } from '../aui';
import { localPath, resolvedSegments } from '../guards';
import { MarkdownDoc } from '../markdown';
import { placeBlockOptions } from './markdown-options';
import { readerKindOf } from '../file-names';
import { fileTypeOf } from '../../plugins';
import { baseName, fileStem } from '../../input/file-name';
import { urlPath } from '../../input/folder-path';
import { setOwn } from '../record';

/** Holds the title that makes a link alone in its paragraph an embed. */
export const EMBED_TITLE = 'embed';

/**
 * Limits the size of a file shown in place, in bytes: the reader didn't open it, so it may not freeze
 * the page for long. Embedded whole on a fast laptop, the 100,000-row example shows in 0.8 s as 9 MB of
 * CSV and as 20 MB of JSON, with the page frozen up to 0.6 s; its first 50,000 rows as JSON (10 MB) in
 * 0.4 s. Under this limit: all of it as CSV, just under half of it as JSON. In decimal units, as
 * formatBytes writes sizes, so the note reads "10 MB".
 */
export const EMBED_MAX_BYTES = 10_000_000;

/** Gives the size past which a file shows as a link where markdown embeds it: its type's own (FileType.embedMaxBytes), else EMBED_MAX_BYTES. */
export const embedMaxBytes = (path: string) =>
	fileTypeOf(path)?.embedMaxBytes ?? EMBED_MAX_BYTES;

/** Holds a link that shows the file it names in place of itself. */
export interface MarkdownEmbed {
	kind: 'embed';
	/** Holds the file's path from the document's folder, without `./` and `//`: `data/timings.csv`. */
	path: string;
	/** Holds the link's address as written, for the link that stays beside the data. */
	href: string;
	/** Holds the link's text, as it shows: the embed's caption. */
	caption: string;
	/** Holds the name options reach it by, the file's name without its extension: `$.blocks.timings`. */
	name: string;
}

/**
 * Finds the file a link's address names for an embed: a path beside the document or below it. Undefined
 * for a URL, an absolute path or one climbing out with `..`: those stay links. A file of a kind that doesn't
 * embed by its name (embedsByName) stays a link too, unless `anyKind`: a link titled `embed` asks for it,
 * so the viewer says why it can't show it (`embedsReadable`).
 */
export function embedTarget(
	href: string,
	anyKind = false
): Pick<MarkdownEmbed, 'path' | 'name'> | undefined {
	const raw = urlPath(href);
	const local = raw === undefined ? undefined : localPath(raw);
	if (!local || !(anyKind || embedsByName(local))) return undefined;
	// Worked out here, so every lookup of the file compares one spelling: `d//t.csv` and `d/./t.csv` are `d/t.csv`.
	const path = local.endsWith('/')
		? local
		: (resolvedSegments(local, false)?.join('/') ?? local);
	return { path, name: fileStem(baseName(path)) };
}

/**
 * Tells whether a file shows in place where markdown embeds it, by its name: data or markdown the viewer
 * reads itself, or an installed plugin's file type that embeds (FileType.embeds: Parquet, a workbook).
 */
export const embedsByName = (name: string) =>
	!!readerKindOf(name) || !!fileTypeOf(name)?.embeds;

/** Tells whether an embed's file is of a kind that shows in place (embedsByName). */
export const embedsReadable = (embed: Pick<MarkdownEmbed, 'path'>) =>
	embedsByName(embed.path);

/** Tells whether an embed shows a markdown file, which shows its text and leaves its own embeds links. */
export const embedsMarkdown = (embed: Pick<MarkdownEmbed, 'path'>) =>
	readerKindOf(embed.path) === 'markdown';

/** Turns a reference's label into the key definitions are found by, as CommonMark matches them. */
export const labelKey = (label: string) =>
	label
		.replace(/[\t\n\r ]+/g, ' ')
		.trim()
		.toLowerCase()
		.toUpperCase();

/** Holds a link reference definition's destination and title, as written. */
export interface LinkDefinition {
	href: string;
	title?: string;
}

/** Holds a micromark event, as far as this reads it. */
type Event = readonly [
	'enter' | 'exit',
	{ type: string; start: { offset: number }; end: { offset: number } },
	...unknown[]
];

/** Lists a text's link reference definitions (`[t]: timings.csv "embed"`) by labelKey, the first of each label winning. */
export function linkDefinitions(
	events: readonly Event[],
	text: string
): Map<string, LinkDefinition> {
	const out = new Map<string, LinkDefinition>();
	let label: string | undefined;
	let def: LinkDefinition | undefined;
	for (const [kind, token] of events) {
		const slice = () => text.slice(token.start.offset, token.end.offset);
		if (token.type === 'definition') {
			if (kind === 'enter') {
				label = undefined;
				def = { href: '' };
			} else if (label !== undefined && def) {
				const key = labelKey(label);
				if (!out.has(key)) out.set(key, def);
				def = undefined;
			}
		} else if (kind === 'enter' && def) {
			if (token.type === 'definitionLabelString') label = slice();
			else if (token.type === 'definitionDestinationString') def.href = slice();
			else if (token.type === 'definitionTitleString') def.title = slice();
		}
	}
	return out;
}

/**
 * Finds the link a paragraph is, when the paragraph holds that link and nothing else: the events from
 * its `link` enter to its exit, and where in `events` they start. `at` is the paragraph's enter.
 */
export function loneLink(
	events: readonly Event[],
	at: number,
	text: string
): { from: number; to: number } | undefined {
	const paragraph = events[at][1];
	const link = events[at + 1];
	if (!link || link[0] !== 'enter' || link[1].type !== 'link') return undefined;
	const written = text
		.slice(paragraph.start.offset, paragraph.end.offset)
		.trim();
	if (
		link[1].start.offset !== paragraph.start.offset
		|| text.slice(link[1].start.offset, link[1].end.offset) !== written
	)
		return undefined;
	for (let to = at + 2; to < events.length; to++)
		if (events[to][1] === link[1]) return { from: at + 1, to };
	return undefined;
}

/**
 * Reads a lone link's address and title: its own `(href "title")`, or the definition its reference
 * names (`[Timings][t]`, `[t][]`, `[t]`). Undefined for a reference no definition matches.
 */
export function linkParts(
	events: readonly Event[],
	from: number,
	to: number,
	text: string,
	definitions: () => Map<string, LinkDefinition>
): LinkDefinition | undefined {
	let label = '';
	let reference: string | undefined;
	let own: LinkDefinition | undefined;
	for (let i = from; i <= to; i++) {
		const [kind, token] = events[i];
		if (kind !== 'enter') continue;
		const slice = text.slice(token.start.offset, token.end.offset);
		switch (token.type) {
			case 'labelText':
				if (!label) label = slice;
				break;
			case 'resource':
				own = { href: '' };
				break;
			case 'resourceDestinationString':
				if (own) own.href = slice;
				break;
			case 'resourceTitleString':
				if (own) own.title = slice;
				break;
			case 'referenceString':
				reference = slice;
				break;
		}
	}
	return own ?? definitions().get(labelKey(reference ?? label));
}

/**
 * Returns the options an embedded file brings, its own aui file's over what its text states, each
 * key moved under the place the file shows at (`$[].ms` → `$.blocks[3].value[].ms`), as a fenced
 * block's are.
 */
export function embedOptions(
	own: AuiOptions | undefined,
	under: Path,
	value: unknown
): AuiOptions {
	const out: AuiOptions = {};
	const placed =
		own && value instanceof MarkdownDoc ? placeBlockOptions(own, value) : own;
	for (const [pattern, fieldOptions] of Object.entries(placed ?? {}))
		for (const p of rootPattern(pattern, under, () => value))
			setOwn(out, p, { ...out[p], ...fieldOptions });
	return out;
}
