// Reads the file a markdown embed names (`[Timings](timings.csv "embed")`) through the host, as the
// viewer would read it opened alone: its text, its own aui file beside it, the options both state
// moved under the place it shows at. MarkdownEmbed.svelte shows what this finds.
import {
	cellReading,
	parseAui,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	embedMaxBytes,
	embedOptions,
	embedsMarkdown,
	embedsReadable,
	type MarkdownEmbed
} from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { placeBlockOptions } from '@arbitrary-ui/core/infer/markdown/markdown-options';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { joinPath, folderOf } from '@arbitrary-ui/core/input/folder-path';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import type { LocalFile } from '../context';

/** Matches a block's HTML that opens with a heading, its words apart. */
const OPENING_HEADING = /^(\s*<h[1-6][^>]*>)([\s\S]*?)(<\/h[1-6]>)/;

/**
 * Makes the heading a block's HTML opens with a link to `href`, the embedded file it stands for. A
 * heading that holds a link stays as it is: a link can't hold another.
 */
export function linkTitle(html: string, href: string): string {
	const m = OPENING_HEADING.exec(html);
	if (!m || /<a[\s>]/.test(m[2])) return html;
	return `${m[1]}<a href="${escapeHtml(href)}">${m[2]}</a>${m[3]}${html.slice(m[0].length)}`;
}

/** Says what became of an embed's file. */
export type EmbedState =
	| { kind: 'loading' }
	/** Not there, or the host reads no files beside the document (the browser extension, an exported page). */
	| { kind: 'missing' }
	/** There, but the host couldn't read it, or it doesn't parse: `reason` says why. */
	| { kind: 'failed'; reason: string }
	/** Larger than its kind shows in place (embedMaxBytes): `size` and `limit` in bytes. */
	| { kind: 'large'; size: number; limit: number }
	/** A file of a kind that doesn't show in place (embedsReadable): it stays a link. */
	| { kind: 'unreadableKind' }
	/** A markdown file embedding itself: it stays a link. */
	| { kind: 'self' }
	| {
			kind: 'data';
			value: unknown;
			/** Marks rows read from a CSV or TSV, which stay a table at any size. */
			table?: true;
			/** Holds what the file and its aui file say, under the embed's place. */
			options: AuiOptions;
			/** Says the file holds more rows than were read (a big Parquet file): `shown` of `total`. */
			part?: DocumentPart;
	  }
	| { kind: 'markdown'; doc: MarkdownDoc; options: AuiOptions };

/**
 * Reads an embed's file for the place `under` (`['blocks', 3, 'value']`) as opening it alone reads it
 * (readFile): a plugin's file (Parquet, a workbook) as its document, else as text. Undefined bytes from
 * the host mean it isn't there. `own` is the document's own text, which a markdown file embedding
 * itself matches. `whole` reads every row of a file a plugin reads in part (the command line's counts).
 */
export async function loadEmbed(
	localFile: LocalFile | undefined,
	embed: Pick<MarkdownEmbed, 'path'>,
	under: Path,
	{
		own,
		locale,
		whole
	}: { own?: string; locale?: string; whole?: boolean } = {}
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
	// Its own aui file says which of its columns read as versions or as lists, and wins over what the
	// file states.
	const beside = await auiBeside(localFile, embed.path);
	if (read.value) {
		const stated = { ...read.auiOptions, ...beside };
		return {
			kind: 'data',
			value: read.value,
			options: embedOptions(stated, under, read.value),
			...(read.part && { part: read.part })
		};
	}
	const text = read.decoded.text;
	const markdown = embedsMarkdown(embed);
	if (markdown && own !== undefined && text === own) return { kind: 'self' };
	const { versions, lists, header } = cellReading(beside ?? {});
	let parsed;
	try {
		parsed = parseResponse(text, embed.path, { versions, lists, header });
	} catch (e) {
		return { kind: 'failed', reason: messageOf(e) };
	}
	const stated = { ...parsed.comments, ...beside };
	if (markdown && parsed.value instanceof MarkdownDoc) {
		const doc = parsed.value;
		return {
			kind: 'markdown',
			doc,
			options: embedOptions(placeBlockOptions(stated, doc), under, doc)
		};
	}
	return {
		kind: 'data',
		value: parsed.value,
		...(parsed.csv !== undefined
			&& Array.isArray(parsed.value) && { table: true as const }),
		options: embedOptions(stated, under, parsed.value)
	};
}

/** Reads the options of the aui file beside the file at `path`; none when it isn't there or can't be read. */
async function auiBeside(
	localFile: LocalFile | undefined,
	path: string
): Promise<AuiOptions | undefined> {
	const blob = await localFile?.(sidecarNames(path).aui).catch(() => undefined);
	return blob && parseAui(await blob.text()).auiOptions;
}

/**
 * Makes the host's reader for what an embedded file names: its paths start at its own folder, as
 * they would were it opened alone. One from the opened folder's root (`/img/a.png`) stays as it is.
 */
export const readerFrom =
	(localFile: LocalFile, path: string): LocalFile =>
	(p) =>
		localFile(p.startsWith('/') ? p : joinPath(folderOf(path), p));
