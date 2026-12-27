// Turns what a host shows of a document into what Export saves: the interactive page, the data and its
// settings zipped, a copy with the added columns. Every host that exports goes through here (the web app,
// the preview page's toolbar), so the masks, what is refused and what is said are the same in each. A host
// adds the page's code (ExportHost.runtime), the files beside the data (DocumentToExport.folder) and its way
// of saving (useSaver).
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import {
	loadLanguage,
	resolvedCatalog,
	type Catalog
} from '@arbitrary-ui/core/i18n/index';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	exportedPart,
	holdsMasked,
	masked,
	wholeMasked
} from '@arbitrary-ui/core/infer/as-shown';
import {
	auiReads,
	parseAui,
	selectQuery,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import {
	canCopyWithAddedFields,
	copiedAs,
	copyWithAddedFields
} from '@arbitrary-ui/core/infer/data-copy';
import type { LogFormat } from '@arbitrary-ui/core/infer/formats/logs';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { InputFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	readAlone,
	type FileRead
} from '@arbitrary-ui/core/input/file-warnings';
import { unusedFolderMaskNotes } from '@arbitrary-ui/core/input/folder-masks';
import { encodeForSave } from '@arbitrary-ui/core/input/fit-encoding';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import { masksOf } from '@arbitrary-ui/core/input/masked-file';
import { namesApart } from '@arbitrary-ui/core/input/open-together';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import {
	FOLDER_AUI,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { unusedEntryNotes } from '@arbitrary-ui/core/input/sidecar-options';
import { unreadDocument } from '@arbitrary-ui/core/input/unread-document';
import {
	asOpened,
	comparisonFiles,
	workFilesWith,
	type WorkDoc
} from '@arbitrary-ui/core/input/work-files';
import type { ZipFile } from '@arbitrary-ui/core/input/zip';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import type { Saved } from '../render/download';
import { checkOnce } from '../render/schema-check.svelte';
import { selectOnce } from '../render/table/query-select.svelte.ts';
import { toast } from '../render/toast';
import type { ViewerSettings } from '../types';
import { downloadDataCopy, downloadPage, downloadWorkFiles } from './download';
import type { ExportAs } from './export-as';
import type { PageOptions } from './page';
import type { EmbeddedRead } from './page-warnings';

/** Holds several files open as one comparison: what the zip holds while it's unchanged. */
export interface ComparedFiles {
	/** Lists every file opened together, sidecars and those left out included. */
	files: (
		| ReadFile
		| (InputFile & {
				/** Reads the file itself, where `text` is what a host read from its bytes. Throws where it can't. */
				bytesOf?: () => Promise<Uint8Array>;
		  })
	)[];
	text: string;
	auiText: string;
	/** Lists the files among them that don't read, which the comparison leaves out. */
	unread?: readonly SkippedFile[];
}

/** Holds a text file's bytes and how they were read. */
export type TextFile = Pick<ReadFile, 'bytes' | 'decoded'>;

/** Holds what an export takes of a document, as it is when the export starts. */
export interface DocumentToExport {
	/** Holds the data and what lies beside it; `name` is the data's file name, `options` those shown. */
	work: WorkDoc;
	/** Holds the page's title, for an exported page and a zip's name. */
	title: string;
	/** Holds the name printed under the document. */
	printedName: string;
	/** Holds how the preview shows the document, and so how an exported page shows it. */
	settings: ViewerSettings;
	format: TextFormat;
	/** Names the aui file whose text `work.auiText` is. */
	auiName: string;
	/** Holds the data file itself, where what shows is read from its bytes. */
	original?: Blob | Uint8Array;
	/** Holds the text file as read, where the host has it: a zip writes the text in its encoding. */
	textFile?: TextFile;
	/** Names that file once its text was typed over: `work` then holds the typed JSON. */
	editedFrom?: string;
	/** Says which format a log is in. */
	log?: LogFormat;
	/** Says the data holds only the first items of its file, read in part. */
	part?: DocumentPart;
	/** Holds why the document doesn't read: nothing is exported then. */
	error?: string;
	/** Holds what reading its file told of it, for an exported page to say what is wrong with it. */
	read: FileRead;
	/** Says which masks hide nothing in it, a sentence each. */
	maskNotes?: readonly string[];
	/** Holds what goes under the reader's options: the schema's, a YAML file's comments. */
	underOptions?: AuiOptions;
	comparison?: ComparedFiles;
	/** Gives the folder the document was read from, whose files it names an exported page carries. */
	folder?: () => Promise<PageOptions['folder']>;
}

/** Holds what exporting takes from the host beside the document. */
export interface ExportHost {
	/** Gives the exported page's own script and styles, which `npm run build:export` builds. */
	runtime: () => Promise<{ js: string; css: string }>;
	/** Holds catalogs beyond the bundled ones. */
	catalogs?: Record<string, Catalog>;
	/** Holds the reader's locale, which an old encoding is guessed by. */
	locale?: string;
}

/** Holds what became of an export, and what to say of it once it is saved (sayNotes). */
export interface Exported {
	saved: Saved;
	notes: string[];
}

/** Lists the ways to export that write a file here; a host prints a PDF and makes a schema itself. */
export type FileExport = Extract<ExportAs, 'page' | 'files' | 'fields'>;

/** Says which of the ways to export a document has, and what to say under a choice. */
export interface ExportChoicesOf {
	can: Record<'files' | 'fields', boolean>;
	/** Says why a choice is off for this document, or what it writes instead. */
	hints: Partial<Record<ExportAs, string>>;
}

/** Works out which ways to export `d` has. */
export function exportChoicesOf(d: DocumentToExport): ExportChoicesOf {
	const files = filesHint(d);
	const fields = fieldsHint(d);
	return {
		can: {
			// A file of bytes can't be written back masked: zipped as it is, it would give the values away.
			files: !givesAway(d),
			// A copy needs columns, in a format that can be written: not a file of bytes, not text read as text.
			fields:
				!d.original
				&& typeof d.work.value !== 'string'
				&& canCopyWithAddedFields(d.work.name)
		},
		hints: { ...(files && { files }), ...(fields && { fields }) }
	};
}

/**
 * Says, near `near`, why nothing of `d` may be saved, and tells whether that is so: it or a file compared
 * doesn't read, or an aui file doesn't, so its masks aren't known.
 */
export function refusesExport(
	d: DocumentToExport,
	near?: Element | null
): boolean {
	const said = whyRefused(d);
	if (said !== undefined) toast(said, near, { tone: 'error', ms: 12000 });
	return said !== undefined;
}

/** Says why nothing of `d` may be saved; undefined where it may. */
function whyRefused(d: DocumentToExport): string | undefined {
	if (d.error !== undefined)
		return unreadDocument(d.work.name, d.error, d.work.text);
	const [broken] = d.comparison?.unread ?? [];
	if (broken) {
		const { files } = d.comparison!;
		const file = files[namesApart(files).indexOf(broken.name)];
		return unreadDocument(broken.name, broken.error, file && textOf(file));
	}
	const aui = unreadAui(d);
	return aui === undefined
		? undefined
		: t('app.exportAuiInvalid', { file: aui });
}

/** Words the question asked before a page or a PDF of a file read in part, which holds that part alone. */
export function partQuestion({ shown, total }: DocumentPart) {
	const n = (count: number) => formatCount(count, uiLanguage());
	return {
		title: t('app.exportPartTitle'),
		body: t('app.exportPartBody', {
			n: n(shown),
			count: shown,
			total: n(total)
		}),
		yes: t('app.exportPartNow')
	};
}

/** Exports `d` as `as` says and saves it. Nothing may refuse it (refusesExport). */
export function exportDocument(
	as: FileExport,
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	if (as === 'files') return zipExport(d, host);
	if (as === 'fields') return fieldsExport(d, host);
	return pageExport(d, host);
}

/** Says, near `near`, what an export left out and why: long enough to read, as the file is saved already. */
export function sayNotes(said: readonly string[], near?: Element | null) {
	// The preview and the files carried may name the same mask.
	const notes = [...new Set(said)];
	if (notes.length)
		toast(notes.join(' '), near, {
			tone: 'warn',
			ms: 8000 + 4000 * notes.length
		});
}

/**
 * Saves the page as one HTML file that shows the document as the preview does: what the select
 * option found, masked, and nothing else of it.
 */
async function pageExport(
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	const language = d.settings.language;
	// The page carries its language's words alone: they must have loaded.
	await loadLanguage(language);
	const { value, auiOptions } = d.work;
	const query = selectQuery(auiOptions, value instanceof MarkdownDoc);
	const found = query ? await selectOnce(value, query, auiOptions) : undefined;
	const part = exportedPart(
		value,
		auiOptions,
		[],
		found && !('error' in found) ? found.matches : undefined,
		d.settings.schemaOptions
	);
	const selected = part.auiOptions !== auiOptions;
	const hidden = new HiddenValues();
	hidden.add(value, masked(value, auiOptions));
	const { schema, schemaFiles } = d.settings;
	// Checked here, not taken from the preview: its last check may be of an older text.
	const schemaChecked =
		schema?.trim() && !selected && !(value instanceof MarkdownDoc)
			? await checkOnce(value, schema, schemaFiles)
			: undefined;
	const folder = await d.folder?.();
	const { saved, notes } = await downloadPage(
		host.runtime,
		{
			...d.settings,
			// The schema describes the whole file: the page would flag the part against it.
			...(selected && { schema: undefined, schemaFiles: undefined }),
			schemaChecked,
			title: d.title,
			fileName: d.printedName,
			read: d.read,
			dataName: d.work.name,
			embedded:
				d.comparison
				&& comparedReads(d.comparison, d.settings.auiOptions.$?.view),
			...part,
			log: d.format === 'log',
			...(d.part && { part: d.part }),
			catalogs: { [language]: resolvedCatalog(language, host.catalogs) }
		},
		{ hidden, folder: folder && { ...folder, holds: [d.work.name] } }
	);
	return {
		saved,
		notes: [...(await maskNotesOf(d, folder, host.locale)), ...notes]
	};
}

/**
 * Zips the data and what lies beside it, as they are in the preview now, with the files the data names
 * by path (a markdown page's embeds and their aui files, images, songs), as an exported page
 * carries them: unzipped, the page reads them where it names them.
 */
async function zipExport(
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	const { work, title, comparison: c } = d;
	const folder = await d.folder?.();
	if (c) {
		// Files of one name keep their folders, which may say their languages.
		const names = namesApart(c.files);
		const files = await Promise.all(c.files.map(zipped));
		const saved = await downloadWorkFiles(
			title,
			comparisonFiles(
				{ ...c, files: files.map((f, i) => ({ ...f, name: names[i] })) },
				work
			)
		);
		return { saved, notes: await maskNotesOf(d, folder, host.locale) };
	}
	const bytes =
		d.original instanceof Blob
			? new Uint8Array(await d.original.arrayBuffer())
			: d.original;
	const { files, notes } = await workFilesWith(
		{ ...work, ...(bytes && { original: bytes }) },
		folder,
		host.locale
	);
	const encoded = inOwnEncoding(files, d);
	const saved = await downloadWorkFiles(title, encoded.files);
	return {
		saved,
		notes: [
			// Found only by writing it: a CSV with quotes out of place.
			...(files[0].name !== work.name && !filesHint(d)
				? [t('app.exportZipAsJson')]
				: []),
			...encoded.notes,
			...(await maskNotesOf(d, folder, host.locale)),
			...notes
		]
	};
}

/** Saves the data again, in its format, with the columns its options add as real fields. */
async function fieldsExport(
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	const { work, underOptions } = d;
	const copy = copyWithAddedFields(
		work.text,
		work.name,
		work.auiOptions,
		underOptions
	);
	if (!copy) return { saved: 'cancelled', notes: [] };
	const saved = await downloadDataCopy(copy);
	return {
		saved,
		notes: await maskNotesOf(d, await d.folder?.(), host.locale)
	};
}

/**
 * Says which masks hide nothing: those the preview named, a folder's entries for files that aren't there,
 * and a folder's masks no file there has a field for. `from` is the folder `d.folder` gives.
 */
export async function maskNotesOf(
	{ maskNotes = [], work, comparison }: DocumentToExport,
	from: PageOptions['folder'],
	locale?: string
): Promise<string[]> {
	const auis = from?.files.length ? (work.folderAui ?? []) : [];
	const names = from?.files.map((path) => baseName(path)) ?? [];
	// Files compared may come from several folders, whose others aren't listed.
	const [aui] = comparison ? [] : auis;
	return [
		...maskNotes,
		...auis.flatMap((f) => unusedEntryNotes(f, names)),
		...(from && aui
			? await unusedFolderMaskNotes(
					aui,
					from.files.filter((path) => !path.includes('/')),
					from.read,
					work.name,
					locale
				)
			: [])
	];
}

/**
 * Writes the data file among `files` in the encoding it was read in, as saving it would. Where that lacks a
 * character typed since, it stays UTF-8, and `notes` says so.
 */
function inOwnEncoding(
	files: ZipFile[],
	{ work: { name }, textFile }: DocumentToExport
): { files: ZipFile[]; notes: string[] } {
	const own = files.find((f) => f.name === name);
	if (!textFile || typeof own?.data !== 'string') return { files, notes: [] };
	const saved = encodeForSave(own.data, { name, ...textFile });
	if (!saved.bytes)
		return {
			files,
			notes: [
				t('app.exportZipUtf8', {
					file: name,
					encoding: saved.encoding,
					char: saved.missing
				})
			]
		};
	const data = saved.bytes;
	return {
		files: files.map((f) => (f === own ? { name, data } : f)),
		notes: []
	};
}

/** Returns a file's bytes as read; a file read from its bytes (a sound) keeps them in `file`. */
async function zipped(f: ComparedFiles['files'][number]): Promise<ZipFile> {
	if ('text' in f)
		return { name: f.name, data: (await f.bytesOf?.()) ?? f.text };
	if (f.file && !f.bytes.length)
		return { name: f.name, data: new Uint8Array(await f.file.arrayBuffer()) };
	return { name: f.name, data: f.bytes };
}

/** Names the first aui file of `d` that doesn't read: its own, a folder's, a compared file's. */
function unreadAui({ work, auiName, comparison }: DocumentToExport) {
	return [
		{ name: auiName, text: work.auiText },
		...(work.folderAui ?? []).map((f) => ({
			name: f.path || FOLDER_AUI,
			text: f.text
		})),
		...(comparison?.files ?? [])
			.filter((f) => isAuiFile(f.name))
			.map((f) => ({ name: f.name, text: textOf(f) }))
	].find((f) => !auiReads(f.text))?.name;
}

/**
 * Lists what reading the files compared told of each, for the page to say. A comparison of differences
 * or a pivot names their keys written twice itself (compare.leftOutTwice), so those views get none here.
 */
function comparedReads(
	{ files }: ComparedFiles,
	view: unknown
): EmbeddedRead[] {
	const noted = view === 'diff' || view === 'pivot';
	const names = namesApart(files);
	const optionsOf = (name: string) => {
		const own = sidecarNames(name).aui.toLowerCase();
		const aui = files.find((f) => f.name.toLowerCase() === own);
		return aui ? parseAui(textOf(aui)).auiOptions : {};
	};
	return files.flatMap((f, i) => {
		if (isAuiFile(f.name)) return [];
		const opened = 'decoded' in f ? f : undefined;
		const fromBytes = opened ? !!opened.value : 'fromBytes' in f && f.fromBytes;
		const read: FileRead = {
			misnamed: opened?.misnamed,
			leftOut: opened?.leftOut,
			...(!fromBytes && {
				decoded: opened?.decoded,
				...readAlone(f.name, textOf(f), optionsOf(f.name)),
				...(noted && { duplicates: undefined })
			})
		};
		return [{ name: names[i], read }];
	});
}

/** Gives the text of a file compared. */
const textOf = (f: ComparedFiles['files'][number]) =>
	'text' in f ? f.text : f.decoded.text;

/**
 * Tells whether a zip of `d`'s own bytes would hand out what a mask hides. Of a file read in part, a mask
 * may hide a value further on.
 */
function givesAway({ original, part, work }: DocumentToExport) {
	const { value, auiOptions } = work;
	return (
		!!original
		&& (holdsMasked(value, auiOptions) || (!!part && !!masksOf(auiOptions)))
	);
}

/** Says why the zip is off, or that the data goes into it as JSON. */
function filesHint(d: DocumentToExport) {
	const { work, comparison } = d;
	if (givesAway(d)) return t('app.exportZipMasked');
	if (comparison)
		return asOpened(comparison, work) ? undefined : t('app.exportZipCombined');
	if (d.editedFrom) return t('app.exportZipEdited');
	return !/\.json$/i.test(work.name)
		&& !(work.value instanceof MarkdownDoc)
		&& (NOT_WRITTEN.has(d.format)
			|| (d.format === 'log' && d.log !== 'json')
			|| wholeMasked(work.auiOptions))
		&& holdsMasked(work.value, work.auiOptions)
		? t('app.exportZipAsJson')
		: undefined;
}

/** Lists the formats data can't be written back in with its masks: it goes into the zip as JSON. */
const NOT_WRITTEN: ReadonlySet<TextFormat> = new Set(['xml', 'toml', 'jwt']);

/** Says why the copy with added columns is off, or which other format it is written in. */
function fieldsHint(d: DocumentToExport) {
	const { work, original, editedFrom, format, log } = d;
	if (original) return t('app.exportFieldsNotWritten');
	if (typeof work.value === 'string') return t('app.exportFieldsText');
	if (editedFrom) return t('app.exportFieldsEdited');
	if (!canCopyWithAddedFields(work.name)) return undefined;
	const to = copiedAs({ format, log, value: work.value });
	if (to === 'ndjson') return t('app.exportFieldsAsLines');
	return to && t('app.exportFieldsAsJson', { format: format.toUpperCase() });
}
