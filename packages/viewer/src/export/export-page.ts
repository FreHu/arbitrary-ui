// Makes the one page an export writes of a document, wherever it runs: the masks, the part a query picks, what is
// refused, the files that go along and what is said of them are decided here once. The hosts whose reader clicks
// Export come through export-document.ts, the command line straight. Only what differs between them is handed in: how
// a query and a schema check run (PageWork), and what becomes of the page. Nothing here may need a browser.
import {
	loadLanguage,
	resolvedCatalog,
	type Catalog
} from '@arbitrary-ui/core/i18n/index';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { exportedPart, masked } from '@arbitrary-ui/core/infer/as-shown';
import {
	auiReads,
	parseAui,
	selectQuery,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import type { Match } from '@arbitrary-ui/core/infer/jsonpath';
import { isLog, type TextFormat } from '@arbitrary-ui/core/infer/locate';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';
import type { InputFile, SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	readAlone,
	type FileRead
} from '@arbitrary-ui/core/input/file-warnings';
import { unusedFolderMaskNotes } from '@arbitrary-ui/core/input/folder-masks';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import { namesApart } from '@arbitrary-ui/core/input/open-together';
import {
	FOLDER_AUI,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { unusedEntryNotes } from '@arbitrary-ui/core/input/sidecar-options';
import { unreadDocument } from '@arbitrary-ui/core/input/unread-document';
import { Refusal } from '@arbitrary-ui/core/input/unreadable';
import type { WorkDoc } from '@arbitrary-ui/core/input/work-files';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import type { ViewerSettings } from '../types';
import {
	exportParts,
	type ExportedPage,
	type PageOptions,
	type PageSource
} from './page';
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
	/** Says the data holds only the first items of its file, read in part. */
	part?: DocumentPart;
	/** Reads the whole file and shows it, where the host can. */
	readWhole?: () => void;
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

/** Holds the work on a document that hosts run their own way: in a worker on a page, straight in the command line. */
export interface PageWork {
	/** Runs the select option's query over the masked value; undefined where it doesn't run, which the page then says. */
	select(
		value: unknown,
		query: string,
		auiOptions: AuiOptions
	): Promise<readonly Match[] | undefined>;
	/** Counts the values that break the document's schema. */
	check(
		value: unknown,
		schema: string,
		files: Record<string, string> | undefined
	): Promise<SchemaChecked>;
	/** Holds catalogs beyond the bundled ones. */
	catalogs?: Record<string, Catalog>;
	/** Holds the reader's locale, which an old encoding is guessed by. */
	locale?: string;
}

/** Holds what a page is made of, and what masks hide in the document. */
export interface MadeSource {
	source: PageSource;
	hidden: HiddenValues;
}

/** Gives the part of the document of `d` that its page holds: what the select option found, masked. */
export async function partToExport(
	d: DocumentToExport,
	work: Pick<PageWork, 'select'>
) {
	const { value, auiOptions } = d.work;
	const query = selectQuery(auiOptions, value instanceof MarkdownDoc);
	return exportedPart(
		value,
		auiOptions,
		[],
		query ? await work.select(value, query, auiOptions) : undefined,
		d.settings.schemaOptions
	);
}

/** Decides what the page of `d` holds: what the select option found, masked, and nothing else of it. */
export async function pageSourceOf(
	d: DocumentToExport,
	work: PageWork
): Promise<MadeSource> {
	const { language, schema, schemaFiles } = d.settings;
	// The page carries its language's words alone: they must have loaded.
	await loadLanguage(language);
	const { value, auiOptions } = d.work;
	const markdown = value instanceof MarkdownDoc;
	const part = await partToExport(d, work);
	const selected = part.auiOptions !== auiOptions;
	const hidden = new HiddenValues();
	hidden.add(value, masked(value, auiOptions));
	// Checked here, not taken from the preview: its last check may be of an older text.
	const schemaChecked =
		schema?.trim() && !selected && !markdown
			? await work.check(value, schema, schemaFiles)
			: undefined;
	return {
		hidden,
		source: {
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
			log: isLog(d.format),
			...(d.part && { part: d.part }),
			catalogs: { [language]: resolvedCatalog(language, work.catalogs) }
		}
	};
}

/**
 * Makes the page of `d` and has `write` write it. Gives what that gives, its notes after those on masks that hide
 * nothing. `made` is what pageSourceOf gave of `d`, for who has it. Throws a Refusal where nothing of `d` may go out.
 */
export async function makePage<T extends { notes: string[] }>(
	d: DocumentToExport,
	work: PageWork,
	write: (
		source: PageSource,
		o: Pick<PageOptions, 'hidden' | 'folder'>
	) => Promise<T>,
	made?: MadeSource
): Promise<T> {
	const refused = whyRefused(d);
	if (refused !== undefined) throw new Refusal(refused);
	const { source, hidden } = made ?? (await pageSourceOf(d, work));
	const folder = await d.folder?.();
	const written = await write(source, {
		hidden,
		folder: folder && { ...folder, holds: [d.work.name] }
	});
	return {
		...written,
		notes: [...(await maskNotesOf(d, folder, work.locale)), ...written.notes]
	};
}

/** Makes the page of `d` as text in parts, for a host that writes it itself; `readable` as in PageOptions. */
export const pageParts = (
	d: DocumentToExport,
	work: PageWork,
	runtime: { js: string; css: string },
	{ readable, made }: { readable?: boolean; made?: MadeSource } = {}
): Promise<ExportedPage> =>
	makePage(
		d,
		work,
		(source, o) => exportParts(runtime, source, { ...o, readable }),
		made
	);

/** Says why nothing of `d` may be saved; undefined where it may. */
export function whyRefused(d: DocumentToExport): string | undefined {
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
export const textOf = (f: ComparedFiles['files'][number]) =>
	'text' in f ? f.text : f.decoded.text;
