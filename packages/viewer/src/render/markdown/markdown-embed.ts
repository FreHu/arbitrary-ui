// Reads the file a markdown embed names (`[Timings](timings.csv "embed")`) through the host, as the
// viewer would read it opened alone: its text, and its aui file, schema and CSS beside it (readBeside),
// the options they state moved under the place it shows at. MarkdownEmbed.svelte shows what this finds.
import {
	bareName,
	cellReading,
	EACH,
	layered,
	parsePattern,
	resolveOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { withClefColumns } from '@arbitrary-ui/core/infer/formats/clef';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { toldBy, type FileRead } from '@arbitrary-ui/core/input/file-warnings';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	embedMaxBytes,
	embedOptions,
	embedsMarkdown,
	embedsReadable,
	type MarkdownEmbed
} from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { parseResponse, type Parsed } from '@arbitrary-ui/core/infer/wire';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { bytesOf } from '@arbitrary-ui/core/input/text-in';
import { schemaLeftOut } from '@arbitrary-ui/core/input/schema-note';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { joinPath, folderOf } from '@arbitrary-ui/core/input/folder-path';
import {
	readBeside,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import {
	masksOf,
	optionsBeside,
	unusedMasksOf
} from '@arbitrary-ui/core/input/masked-file';
import {
	withComments,
	type UnusedMask
} from '@arbitrary-ui/core/input/sidecar-options';
import { placeCellLooks } from '@arbitrary-ui/core/infer/place-cell-looks';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import type { LocalFile, RenderSettings } from '../context';
import { markdownCheck } from './markdown-check.svelte';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Matches a block's HTML that opens with a heading, its words apart. */
const OPENING_HEADING =
	/^(\s*(?:<!--[^>]*-->\s*)*<h[1-6][^>]*>)([\s\S]*?)(<\/h[1-6]>)/;

/**
 * Makes the heading a block's HTML opens with a link to `href`, the embedded file it stands for. A
 * heading that holds a link stays as it is: a link can't hold another.
 */
export function linkTitle(html: string, href: string): string {
	const m = OPENING_HEADING.exec(html);
	if (!m || /<a[\s>]/.test(m[2])) return html;
	return `${m[1]}<a href="${escapeHtml(href)}">${m[2]}</a>${m[3]}${html.slice(m[0].length)}`;
}

/** Holds what lies beside an embedded file and applies to it, as when it is opened alone. */
export interface EmbedBeside {
	/** Holds its JSON Schema's text, which its values are checked against. */
	schema?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder. */
	schemaFiles: Record<string, string>;
	/** Holds its own CSS, which restyles it alone. */
	css?: string;
	/** Holds what the file states itself, under what its schema says (titles, names of codes), at the embed's place. */
	schemaOptions: AuiOptions;
	/** Holds the masks of its own aui file and its folder's, by paths from the file: undefined where they set none. */
	masks?: AuiOptions;
	/** Says that one of those files isn't JSON, so what they mask isn't known. */
	masksUnknown: boolean;
	/** Lists the masks of its own aui file that hide nothing in it. */
	unusedMasks: UnusedMask[];
}

/** Holds the options of the document around an embed: all, and those not its folder's `aui.json`'s (documentOptions). */
type Around = Pick<RenderSettings, 'auiOptions' | 'ownOptions'>;

/**
 * Lays the document's options over those an embedded file brings, option by option, whichever way the document names
 * the field: by its name, or by its place.
 */
export const overEmbed = (options: AuiOptions, around: Around): AuiOptions => ({
	...around.auiOptions,
	...embedUnder(options, around)
});

/**
 * Gives the options an embedded file brings, at its place, with the document's over them. By itself a name in the
 * document loses to them, as a path wins over a name. What the document's folder says of a name is left to that: the
 * file's own aui file wins over it, as opened alone. A field either masks stays masked: what reads the options, such as
 * a schema's marks, must know that its value isn't there.
 */
export function embedUnder(
	options: AuiOptions,
	{ auiOptions, ownOptions = auiOptions }: Around
): AuiOptions {
	const named = (o: AuiOptions, names: boolean) =>
		Object.entries(o).filter(([key]) => !!bareName(key) === names);
	const own = Object.fromEntries([
		...named(ownOptions, true),
		...named(auiOptions, false)
	]);
	const out: AuiOptions = {};
	for (const [pattern, brought] of Object.entries(options)) {
		const over = resolveOptions(own, placeOf(pattern));
		setOwn(out, pattern, {
			...layered(brought, over),
			...(brought.mask && !over?.mask && { mask: brought.mask })
		});
	}
	return out;
}

/** Gives the place a path names, `[]` and `[*]` as every item; a field at its end is told from a place in a list. */
const placeOf = (pattern: string): Path =>
	parsePattern(pattern)!.map((s, i, all) => {
		if (s === '*') return EACH;
		const field = i === all.length - 1 && !pattern.endsWith(`[${s}]`);
		return /^\d+$/.test(s) && !field ? Number(s) : s;
	});

/** Says what became of an embed's file. */
export type EmbedState =
	| { kind: 'loading' }
	/** Not there, or the host reads no files beside the document (the browser extension, an exported page). */
	| { kind: 'missing' }
	/** There, but the host couldn't read it, or it doesn't parse: `reason` says why. */
	| { kind: 'failed'; reason: string }
	/** Larger than its kind shows in place (embedMaxBytes): `size` and `limit` in bytes. */
	| { kind: 'large'; size: number; limit: number }
	/** Markdown left unread: laying it out would freeze the page (markdownCheck). */
	| { kind: 'slow' }
	/** A file of a kind that doesn't show in place (embedsReadable): it stays a link. */
	| { kind: 'unreadableKind' }
	/** A markdown file embedding itself: it stays a link. */
	| { kind: 'self' }
	| {
			kind: 'data';
			value: unknown;
			/** Marks rows read from a CSV or TSV, which stay a table at any size. */
			table?: true;
			/** Holds what its aui file and its folder's say, under the embed's place. */
			options: AuiOptions;
			/** Says the file holds more rows than were read (a big Parquet file): `shown` of `total`. */
			part?: DocumentPart;
			beside: EmbedBeside;
			/** Holds what reading the file told of it (fileWarnings). */
			read: FileRead;
	  }
	| {
			kind: 'markdown';
			doc: MarkdownDoc;
			options: AuiOptions;
			beside: EmbedBeside;
			read: FileRead;
	  };

/**
 * Reads an embed's file for the place `under` (`['blocks', 3, 'value']`) as opening it alone reads it
 * (readFile): a plugin's file (Parquet, a workbook) as its document, else as text. Undefined bytes from
 * the host mean it isn't there. `own` is the document's own text, which a markdown file embedding
 * itself matches. `language` is the one the document's aui files are
 * read in. `whole` reads every row of a file a plugin reads in part (the command line's counts).
 */
export async function loadEmbed(
	localFile: LocalFile | undefined,
	embed: Pick<MarkdownEmbed, 'path'>,
	under: Path,
	{
		own,
		locale,
		language,
		whole
	}: { own?: string; locale?: string; language: string; whole?: boolean }
): Promise<Exclude<EmbedState, { kind: 'loading' }>> {
	let blob: Blob | undefined;
	try {
		blob = await localFile?.(embed.path);
	} catch (e) {
		return { kind: 'failed', reason: messageOf(e) };
	}
	if (!blob) return { kind: 'missing' };
	if (!embedsReadable(embed)) return { kind: 'unreadableKind' };
	const limit = embedMaxBytes(embed.path);
	if (blob.size > limit) return { kind: 'large', size: blob.size, limit };
	// No date: an embed's file is read for what it holds (`lastModified: 0` says unknown).
	const read = await readFile(
		new File([blob], baseName(embed.path), { lastModified: 0 }),
		undefined,
		locale,
		{ whole }
	);
	if (read.error) return { kind: 'failed', reason: read.error };
	const text = read.value ? '' : read.decoded.text;
	// What lies beside it, found as opening it alone finds it: its aui file, its schema
	// (readSchema) and CSS.
	const found = await readBeside(
		besideReader(localFile, embed.path),
		baseName(embed.path),
		text
	);
	const reading = async (path: string) => {
		const file = await localFile?.(path).catch(() => undefined);
		return file && bytesOf(file);
	};
	// Which of its columns read as versions or as lists, and whether it has a header, its aui files say.
	const alone = await optionsBeside(embed.path, reading, language);
	const beside = alone.auiOptions;
	/** Moves the options that apply to it under its place; `stated` is what it states itself. */
	const placed = (value: unknown, stated: AuiOptions | undefined) =>
		embedOptions(withClefColumns(beside, stated ?? {}), under, value);
	const besideFor = (value: unknown, comments?: AuiOptions): EmbedBeside => ({
		masks: masksOf(beside),
		masksUnknown: alone.unknown,
		unusedMasks: unusedMasksOf(embed.path, value, alone),
		schema: found.schema,
		schemaFiles: found.schemaFiles,
		css: found.css,
		schemaOptions: embedOptions(
			withComments(
				comments,
				schemaOptionsOf(found.schema, found.schemaFiles),
				read.auiOptions
			),
			under,
			value
		)
	});
	if (read.value) {
		placeCellLooks(read.value, [], read.auiOptions);
		return {
			kind: 'data',
			value: read.value,
			options: placed(read.value, read.auiOptions),
			...(read.part && { part: read.part }),
			beside: besideFor(read.value),
			read: { misnamed: read.misnamed, leftOut: read.leftOut }
		};
	}
	const markdown = embedsMarkdown(embed);
	if (markdown && own !== undefined && text === own) return { kind: 'self' };
	if (markdown && !(await markdownCheck.readable(text, embed.path)))
		return { kind: 'slow' };
	const cells = cellReading(beside);
	let parsed: Parsed;
	try {
		parsed = parseResponse(text, embed.path, cells);
		// A token stays the text it is: nothing in the document says that its signature isn't checked.
		// Bare in a file named `.json`, it is no JSON string to read.
		if (parsed.token)
			parsed = {
				value: text.trimStart().startsWith('"') ? parseJson(text) : text
			};
	} catch (e) {
		return { kind: 'failed', reason: messageOf(e) };
	}
	const fileRead: FileRead = {
		schema: schemaLeftOut({ name: embed.path, text, ...found }, found),
		decoded: read.decoded,
		misnamed: read.misnamed,
		...toldBy(parsed, beside),
		headerStated: cells.header !== undefined
	};
	if (markdown && parsed.value instanceof MarkdownDoc) {
		const doc = parsed.value;
		return {
			kind: 'markdown',
			doc,
			options: placed(doc, parsed.comments),
			beside: besideFor(doc, parsed.comments),
			read: fileRead
		};
	}
	return {
		kind: 'data',
		value: parsed.value,
		...(parsed.csv !== undefined
			&& Array.isArray(parsed.value) && { table: true as const }),
		options: placed(parsed.value, parsed.comments),
		beside: besideFor(parsed.value, parsed.comments),
		read: fileRead
	};
}

/** Reads the folder of the file at `path` through the host, for readBeside: a file it can't read is none. */
const besideReader = (
	localFile: LocalFile | undefined,
	path: string
): FolderReader => ({
	read: async (p) => {
		const blob = await localFile?.(joinPath(folderOf(path), p)).catch(
			() => undefined
		);
		return blob && bytesOf(blob);
	}
});

/**
 * Makes the host's reader for what an embedded file names: its paths start at its own folder, as
 * they would were it opened alone. One from the opened folder's root (`/img/a.png`) stays as it is.
 */
export const readerFrom =
	(localFile: LocalFile, path: string): LocalFile =>
	(p) =>
		localFile(p.startsWith('/') ? p : joinPath(folderOf(path), p));
