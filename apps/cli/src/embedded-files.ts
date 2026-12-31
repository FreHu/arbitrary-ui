// Reads the files a markdown file embeds (`[Timings](timings.csv "embed")`) from disk, as the viewer
// reads them through its host (loadEmbed): each with its own aui file and schema, the options they
// state moved under the embed's place. The command line reads the folder the file is in, so it shows what the
// app shows where it reads that folder too.
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import {
	MarkdownDoc,
	type MarkdownBlock
} from '@arbitrary-ui/core/infer/markdown';
import {
	holdsMasked,
	masked,
	placedOptions
} from '@arbitrary-ui/core/infer/as-shown';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import { unusedMaskText } from '@arbitrary-ui/core/input/sidecar-options';
import { leftOutUnderMasks } from '@arbitrary-ui/core/input/schema-note';
import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
import {
	embedUnder,
	loadEmbed,
	type EmbedState
} from '@arbitrary-ui/viewer/render/markdown/markdown-embed';
import { bytesOf, folderOfInput, type DataInput } from './data-input';
import { namedIn } from './folder-files';
import { sayFileWarnings } from './say-warnings';
import type { PageSource } from '@arbitrary-ui/viewer/export/page';
import type { EmbeddedRead } from '@arbitrary-ui/viewer/export/page-warnings';
import {
	exportFile,
	foundIn,
	maskWarnings,
	type Exported,
	type ExportOptions
} from './export-file';
import { textIn } from '@arbitrary-ui/core/input/text-in';

export interface Embedded {
	/** Holds the document with each embed read in as a data block of the same name, at the same place. */
	value: unknown;
	/** Holds what the aui files beside the embedded files say, at the embeds' places, the document's options over them. */
	auiOptions: AuiOptions;
	/** Holds what the embedded files state themselves, and their schemas, at the same places. */
	schemaOptions: AuiOptions;
	/** Holds what the masks of the embedded files' own aui files hide. */
	hidden: HiddenValues;
	/** Lists the embeds that stay links, and why, and the masks of the others' own aui files that hide nothing. */
	warnings: string[];
	/** Lists the files read into their places (PageOptions.folder's `holds`). */
	holds: string[];
	/** Lists what is wrong with the files read into their places, said already. */
	fileWarnings: string[];
	/** Holds what reading each told of it, for an exported page to say it too. */
	embedded: EmbeddedRead[];
}

/** Reads a file from `dir` as the viewer's host would; undefined when there's no such file. */
const fileIn = (dir: string) => async (path: string) => {
	const bytes = await namedIn(dir)(path);
	return bytes && new Blob([bytes as Uint8Array<ArrayBuffer>]);
};

/**
 * Reads the files a markdown file embeds from `dir`, the folder it is in, each into its embed's place as
 * the data it holds (or the markdown it is, its own embeds left links). Without a folder, all stay links. `value` and nothing else for any other document.
 * `around` holds the document's own, which go over theirs, as the page lays them; `language` is the one they are read in.
 */
export async function withEmbeds(
	value: unknown,
	dir: string | undefined,
	{
		own,
		locale,
		language,
		around
	}: {
		own: string;
		locale?: string;
		language: string;
		around: Pick<PageSource, 'auiOptions' | 'ownOptions'>;
	}
): Promise<Embedded> {
	const hidden = new HiddenValues();
	if (!(value instanceof MarkdownDoc) || !value.blocks.some(isEmbed))
		return {
			value,
			auiOptions: {},
			schemaOptions: {},
			hidden,
			warnings: [],
			holds: [],
			fileWarnings: [],
			embedded: []
		};
	const localFile =
		dir === undefined ? () => Promise.resolve(undefined) : fileIn(dir);
	const placed = {
		auiOptions: placedOptions(value, around.auiOptions),
		ownOptions: around.ownOptions && placedOptions(value, around.ownOptions)
	};
	const auiOptions: AuiOptions = {};
	const schemaOptions: AuiOptions = {};
	// By block, so they read in the file's order whichever embed is read first.
	const warnings: string[][] = [];
	const holds: string[] = [];
	// By block too.
	const found: string[][] = [];
	const embedded: EmbeddedRead[] = [];
	const blocks = await Promise.all(
		value.blocks.map(async (b, i): Promise<MarkdownBlock> => {
			if (!isEmbed(b)) return b;
			const read = await loadEmbed(localFile, b, ['blocks', i, 'value'], {
				own,
				locale,
				language,
				// Every row, as a Parquet file opened alone counts them: report and expr total what they read.
				whole: true
			});
			if (
				(read.kind === 'data' || read.kind === 'markdown')
				&& read.beside.masksUnknown
			) {
				warnings[i] = [
					`Embedded ${b.path}: the aui file beside it isn't JSON, so its masks aren't known. It stays a link.`
				];
				return b;
			}
			if (read.kind === 'data' || read.kind === 'markdown') {
				Object.assign(auiOptions, embedUnder(read.options, placed));
				Object.assign(schemaOptions, read.beside.schemaOptions);
				const own = read.kind === 'data' ? read.value : read.doc;
				// Masked as the file opened alone is; the document's masks go over them, as in the app.
				const shown = masked(own, read.beside.masks);
				hidden.add(own, shown);
				holds.push(b.path);
				const { schema, schemaFiles, masks } = read.beside;
				// One hidden whole goes without its schema, which tells what it holds.
				const against =
					read.kind === 'data' && schema?.trim() && typeof shown !== 'string'
						? { text: schema, files: schemaFiles }
						: undefined;
				const breaks = against && foundIn(own, against.text, against.files);
				found[i] = sayFileWarnings(b.path, read.read, locale);
				embedded[i] = {
					name: b.path,
					read: {
						...read.read,
						schema: leftOutUnderMasks(read.read.schema, read.beside.masks)
					},
					at: ['blocks', i, 'value'],
					schema: against,
					checked: holdsMasked(own, masks) ? undefined : breaks?.checked
				};
				warnings[i] = [
					...(breaks?.lines ?? []).map((line) => `Embedded ${b.path}: ${line}`),
					...read.beside.unusedMasks.map(unusedMaskText)
				];
				return {
					kind: 'data',
					lang: b.path.split('.').at(-1) ?? '',
					name: b.name,
					value: shown,
					...(read.kind === 'data' && read.table && { table: true as const })
				};
			}
			warnings[i] = [`Embedded ${b.path}: ${whyNot(read)}`];
			return b;
		})
	);
	return {
		value: new MarkdownDoc(value.frontMatter, blocks, value.frontMatterError),
		auiOptions,
		schemaOptions,
		hidden,
		holds,
		fileWarnings: Object.values(found).flat(),
		embedded: Object.values(embedded),
		// Skips the blocks that left none.
		warnings: Object.values(warnings).flat()
	};
}

/**
 * Reads the data file as exportFile does, a markdown file with the files it embeds read in (withEmbeds):
 * what `report` and `expr` count.
 */
export async function exportWithEmbeds(
	input: DataInput,
	o: ExportOptions
): Promise<Exported & { holds: string[] }> {
	const read = await exportFile(input, o);
	const { doc, hidden, warnings, own, fileWarnings } = read;
	const embedded = await withEmbeds(doc.value, folderOfInput(input), {
		own: textIn(bytesOf(input)),
		locale: o.locale ?? o.language,
		language: o.language,
		around: doc
	});
	hidden.addAll(embedded.hidden);
	return {
		...read,
		hidden,
		holds: embedded.holds,
		fileWarnings: [...fileWarnings, ...embedded.fileWarnings],
		own,
		doc: {
			...doc,
			value: embedded.value,
			embedded: embedded.embedded,
			auiOptions: { ...doc.auiOptions, ...embedded.auiOptions },
			...(embedded.value !== doc.value && {
				schemaOptions: { ...embedded.schemaOptions, ...doc.schemaOptions }
			})
		},
		warnings: [
			...new Set([
				...warnings,
				...embedded.warnings,
				// Which masks reach nothing is known once the files are in their places.
				...(embedded.value === doc.value
					? []
					: own.flatMap(({ from, text }) =>
							maskWarnings(from, text, embedded.value, doc.auiOptions)
						))
			])
		]
	};
}

/** Says why an embed stays a link, as the page says it. */
function whyNot(
	read: Exclude<EmbedState, { kind: 'loading' | 'data' | 'markdown' }>
): string {
	switch (read.kind) {
		case 'missing':
			return 'not found, so it stays a link.';
		case 'unreadableKind':
			return 'not a kind of file the page shows in place, so it stays a link. Open it on its own.';
		case 'self':
			return 'the file embeds itself, so it stays a link.';
		case 'large':
			return `${formatBytes(read.size)}, larger than the page shows in place (${formatBytes(read.limit)}), so it stays a link.`;
		case 'failed':
			return `couldn't read it, so it stays a link: ${read.reason}`;
	}
}

const isEmbed = (
	b: MarkdownBlock
): b is Extract<MarkdownBlock, { kind: 'embed' }> => b.kind === 'embed';
