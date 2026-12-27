// Works out what a page that shows one file gives the viewer, without a mounted one: VS Code's
// preview, Orca's editor and DeepSeek Harness's tab each get the file and what lies beside it their
// own way, and hand both here.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { readFile } from '@arbitrary-ui/core/input/decode';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { Beside, FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { SchemaLoad } from '@arbitrary-ui/core/input/schema-note';
import { skipped } from '@arbitrary-ui/core/input/settle';
import {
	auiFilesUsed,
	documentOptions,
	ownMasks,
	type AuiSources,
	type FileProblem
} from '@arbitrary-ui/core/input/sidecar-options';
import type { TextFile } from '../export/export-document';
import type { ViewerDoc } from '../types';

/** Holds the file to show. */
export interface ShownFile {
	name: string;
	/** Holds its text, or its bytes as they are on disk. */
	text: string | Uint8Array<ArrayBuffer>;
	/** Says when it last changed; unset where the host doesn't know. */
	modified?: number;
}

/**
 * Holds what the host read beside the file (core's readBeside), with the `aui.json` of its folders and
 * the text of the file that joins its document (a song's lyrics).
 */
export type BesideFiles = Partial<Beside> & {
	folderAui?: readonly FolderAui[];
	companion?: string;
	/** Says what became of each schema on the web, for a host that loads them. */
	schemaLoads?: Record<string, SchemaLoad>;
};

/** Holds a document, less what the reader picked and the host's callbacks. */
export type ShownDoc = Pick<ViewerDoc, 'text' | 'auiOptions' | 'css'>
	& Partial<ViewerDoc>;

/**
 * Says where an Alt+click on a value goes: a range for the host to select, the preview to reveal it
 * in, or nowhere.
 */
export type SourceTarget<Range extends TextRange = TextRange> =
	| Range
	| { reveal: Path }
	| undefined;

/** Holds what a file shows as, or why it can't be read. */
export type DocShown<Range extends TextRange = TextRange> = (
	| {
			doc: ShownDoc;
			unreadable?: undefined;
			/** Says where each option comes from, for Save view to write an edit back into the folder entry that set it. */
			sources: AuiSources;
	  }
	| { doc?: undefined; unreadable: SkippedFile; sources?: undefined }
) & {
	/** Lists what the files beside the data say wrong, by file. */
	problems: FileProblem[];
	/** Says where an Alt+click on the value at `path` (at `range` in the shown text) goes. */
	sourceOf(range: TextRange | undefined, path: Path): SourceTarget<Range>;
};

/**
 * Works out what the files beside the data file `name` make of how it shows, and what they say wrong,
 * without the text's comments: the shared Viewer lays those in from its own read. A host calls this
 * again after it writes one of the files.
 */
export function besideShown(
	name: string,
	beside: BesideFiles,
	language: string
) {
	const { problems, sources, ...options } = documentOptions({
		aui: beside.auiText,
		folders: beside.folderAui,
		schema: beside.schema,
		schemaFiles: beside.schemaFiles,
		language,
		names: { data: name, schema: beside.schemaPath }
	});
	return {
		doc: {
			...options,
			auiFiles: auiFilesUsed(sources),
			ownMasks: ownMasks(sources),
			auiInvalid: !!readAui(beside.auiText ?? '').invalid,
			schema: beside.schema,
			schemaFiles: beside.schemaFiles,
			schemaFrom: { path: beside.schemaPath, loads: beside.schemaLoads },
			css: beside.css ?? '',
			files: {
				auiText: beside.auiText ?? '',
				...(beside.folderAui && { folderAui: beside.folderAui })
			}
		},
		problems,
		sources
	};
}

/**
 * Reads a file into what it shows as: its text, or a document of what its bytes say (a sound file's
 * tags, with the `companion` beside it joined, its lyrics), or their text in the encoding they're in
 * (a BOM, UTF-8, else the likeliest), as every host reads a data file. A document comes with what its
 * file states about how it shows (a workbook's number formats). `whole` reads every item of a big file
 * (FileFacts.whole); without it, a document says when it holds only the first (`part`). A document
 * read from bytes comes as its `value`, with no text: nothing here shows or selects in it, and writing
 * it as JSON for the viewer to parse back cost seconds on a million rows. The bytes say which it is,
 * not the name: a workbook may be called `export.csv`.
 */
async function openedOf(
	{ name, text, modified = 0 }: ShownFile,
	companion: string | undefined,
	whole: boolean
) {
	const asText = (text: string, textFile?: TextFile, misnamed?: boolean) => ({
		text,
		textFile,
		misnamed,
		original: undefined,
		value: undefined,
		fileOptions: undefined,
		part: undefined,
		leftOut: undefined,
		readError: undefined as string | undefined
	});
	if (typeof text === 'string') return asText(text);
	const read = await readFile(
		new File([text], name, { lastModified: modified }),
		companion,
		navigator.language,
		{ whole }
	);
	if (!read.value) return asText(read.decoded.text, read, read.misnamed);
	return {
		text: '',
		textFile: undefined,
		original: text,
		value: read.value,
		fileOptions: read.auiOptions,
		part: read.part,
		leftOut: read.leftOut,
		readError: read.error,
		misnamed: read.misnamed
	};
}

/**
 * Works out what one file shows, with the files beside it, their words in `language`. A file that
 * can't be read shows nothing new.
 */
export async function docShown(
	file: ShownFile,
	beside: BesideFiles,
	language: string,
	whole = false
): Promise<DocShown> {
	let opened: Awaited<ReturnType<typeof openedOf>>;
	try {
		opened = await openedOf(file, beside.companion, whole);
	} catch (e) {
		return {
			unreadable: skipped(file.name, e),
			problems: [],
			sourceOf: () => undefined
		};
	}
	const { doc, problems, sources } = besideShown(file.name, beside, language);
	return {
		// Everything of the file is always named: the viewer keeps what a change leaves out, and a
		// text file after an image or a Parquet file would show the last one's value.
		doc: { ...doc, ...opened, name: file.name },
		problems,
		sources,
		sourceOf: (range, path) => (opened.value ? { reveal: path } : range)
	};
}
