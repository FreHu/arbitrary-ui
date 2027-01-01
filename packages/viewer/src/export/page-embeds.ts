// Reads the files a markdown page embeds for its export: what is wrong with each, for the page to say, and those that
// can't go as a file, which go into their place as their masked data. Every other one is carried, and the page draws it.
import { holdsMasked, masked } from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import type { DataUsing } from '@arbitrary-ui/core/infer/used-keys';
import {
	MarkdownDoc,
	type MarkdownBlock
} from '@arbitrary-ui/core/infer/markdown';
import type { MarkdownEmbed } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import {
	checkedAgainst,
	type SchemaChecked
} from '@arbitrary-ui/core/infer/schema/schema-file';
import type { Carried } from '@arbitrary-ui/core/input/carried-files';
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import type { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import type { CarriedFile } from '@arbitrary-ui/core/input/masked-file';
import { leftOutUnderMasks } from '@arbitrary-ui/core/input/schema-note';
import {
	embedUnder,
	loadEmbed,
	type EmbedState
} from '../render/markdown/markdown-embed';
import type { PageOptions } from './page';
import type { EmbeddedRead } from './page-warnings';
import { assignOwn } from '@arbitrary-ui/core/infer/record';

/** Holds an embed's file as read whole, and where it shows. */
export interface ReadEmbed {
	block: MarkdownEmbed;
	/** Says which of the document's blocks it is. */
	i: number;
	at: Path;
	read: Extract<EmbedState, { kind: 'data' | 'markdown' }>;
	/** Says a page would read only its first items (a big Parquet file), with no way to the rest. */
	inPart: boolean;
}

/** Says what the embeds are read by: the reader's locale and the document's language. */
interface Reading {
	locale?: string;
	language: string;
}

const blob = (bytes: Uint8Array | undefined) =>
	bytes && new Blob([bytes as Uint8Array<ArrayBuffer>]);

/** Reads the embeds of `value` that show in place, as they are, each whole. Those that don't show stay links. */
export async function readEmbeds(
	value: unknown,
	folder: PageOptions['folder'],
	o: Reading
): Promise<ReadEmbed[]> {
	if (!(value instanceof MarkdownDoc) || !folder) return [];
	const file = async (path: string) => blob(await folder.read(path));
	const found: ReadEmbed[] = [];
	for (const [i, block] of value.blocks.entries()) {
		if (block.kind !== 'embed') continue;
		const at: Path = ['blocks', i, 'value'];
		let read = await loadEmbed(file, block, at, o);
		const inPart = read.kind === 'data' && !!read.part;
		if (inPart) read = await loadEmbed(file, block, at, { ...o, whole: true });
		if (read.kind === 'data' || read.kind === 'markdown')
			found.push({ block, i, at, read, inPart });
	}
	return found;
}

/** Tells whether an embed's content goes with the page: as a file, or in its place where it can't be written masked. */
export const goesAlong = (
	{ block, read, inPart }: ReadEmbed,
	files: ReadonlyMap<string, CarriedFile>,
	left: Carried['left']
): boolean =>
	files.has(block.path)
	|| inPart
	|| (read.kind === 'data'
		&& left.some((l) => l.path === block.path && l.why === 'format'));

/** Gives what the embeds hold and what adds columns to them, by their paths, for the options that name those (usedKeys). */
export const usingOf = (
	embeds: readonly ReadEmbed[]
): ReadonlyMap<string, DataUsing> =>
	new Map(
		embeds.map(({ block, read }) => [
			block.path,
			{
				value: read.kind === 'data' ? read.value : read.doc,
				auiOptions: read.options,
				schemaOptions: read.beside.schemaOptions
			}
		])
	);

/**
 * Checks an embedded file as written against its schema. Undefined where it has none, or where a mask of its
 * own or of the document's (`auiOptions`, the file shown `at` a place) hides a value of it: that one may be
 * among those that break it.
 */
const embedChecked = (
	{ read, at }: ReadEmbed,
	auiOptions: AuiOptions
): SchemaChecked | undefined => {
	if (read.kind !== 'data') return undefined;
	const { schema, schemaFiles, masks } = read.beside;
	return schema?.trim()
		&& !holdsMasked(read.value, masks)
		&& !holdsMasked(read.value, auiOptions, at)
		? checkedAgainst(read.value, schema, schemaFiles)
		: undefined;
};

/** Keeps the keys written twice that one of `values`, each a whole file's as the page holds it, still holds. */
export const heldKeys = (
	duplicates: readonly DuplicateKey[],
	values: readonly unknown[]
) =>
	duplicates.filter((d) =>
		values.some((v) => valueAt(v, [...d.path, d.key]) !== undefined)
	);

/**
 * Gives what reading told of each embed the page carries: of its file as it is, its keys only where the file
 * carried, masks applied, still holds them.
 */
export async function carriedReads(
	embeds: readonly ReadEmbed[],
	files: ReadonlyMap<string, CarriedFile>,
	auiOptions: AuiOptions,
	o: Reading
): Promise<EmbeddedRead[]> {
	const found: EmbeddedRead[] = [];
	for (const e of embeds) {
		const { block, at, read } = e;
		if (!files.has(block.path)) continue;
		let { duplicates } = read.read;
		if (duplicates) {
			const carried = await loadEmbed(
				(path) => Promise.resolve(blob(files.get(path)?.bytes)),
				block,
				at,
				{ ...o, whole: true }
			);
			duplicates = heldKeys(
				duplicates,
				carried.kind === 'data' ? [carried.value] : []
			);
		}
		found.push({
			name: block.path,
			// The page says at the embed what isn't applied of its schema.
			read: { ...read.read, duplicates, schema: undefined },
			at,
			checked: embedChecked(e, auiOptions)
		});
	}
	return found;
}

/** Holds a document with the embeds that can't go as a file in their places, and what those bring. */
interface InPlace {
	value: MarkdownDoc;
	auiOptions: AuiOptions;
	schemaOptions: AuiOptions;
	embedded: EmbeddedRead[];
	/** Lists the files whose content is in the document now. */
	held: string[];
}

/**
 * Puts the embeds of `doc` that can't go as a file into their places, as the data they hold under every mask: a kind
 * that can't be written back masked (`left`: a workbook, XML, a log), and one a page would show in part. An embedded
 * markdown file never is: it would show as its blocks, not its text. Adds what the masks hide to `hidden`.
 */
export function embedsInPlace(
	doc: MarkdownDoc,
	embeds: readonly ReadEmbed[],
	left: Carried['left'],
	around: { auiOptions: AuiOptions; ownOptions?: AuiOptions },
	hidden: HiddenValues
): InPlace | undefined {
	const cannotGo = new Set(
		left.flatMap(({ path, why }) => (why === 'format' ? [path] : []))
	);
	const out = {
		auiOptions: {} as AuiOptions,
		schemaOptions: {} as AuiOptions,
		embedded: [] as EmbeddedRead[],
		held: [] as string[]
	};
	const blocks: MarkdownBlock[] = [...doc.blocks];
	for (const e of embeds) {
		const { block, i, at, read } = e;
		const goes = !e.inPart && !cannotGo.has(block.path);
		if (goes || read.kind !== 'data' || read.beside.masksUnknown) continue;
		const { schema, schemaFiles, masks } = read.beside;
		const value = masked(masked(read.value, masks), around.auiOptions, at);
		hidden.add(read.value, value);
		blocks[i] = {
			kind: 'data',
			lang: extensionOf(block.path),
			name: block.name,
			value,
			...(read.table && { table: true })
		};
		assignOwn(out.auiOptions, embedUnder(read.options, around));
		assignOwn(out.schemaOptions, read.beside.schemaOptions);
		out.held.push(block.path);
		out.embedded.push({
			name: block.path,
			read: {
				...read.read,
				schema: leftOutUnderMasks(read.read.schema, masks)
			},
			at,
			// One hidden whole goes without its schema, which tells what it holds.
			schema:
				schema?.trim() && typeof value !== 'string'
					? { text: schema, files: schemaFiles }
					: undefined,
			checked: embedChecked(e, around.auiOptions)
		});
	}
	return out.held.length
		? {
				...out,
				value: new MarkdownDoc(doc.frontMatter, blocks, doc.frontMatterError)
			}
		: undefined;
}
