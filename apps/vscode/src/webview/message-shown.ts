// Works out what a `doc` or `files` message shows and what the webview tells the host about it, without
// VS Code's API or a mounted viewer: main.ts posts the replies and mounts what shows.
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { decodeBytes, readFile } from '@arbitrary-ui/core/input/decode';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { skipped } from '@arbitrary-ui/core/input/settle';
import {
	auiFilesUsed,
	ownMasks,
	type AuiSources,
	documentOptions
} from '@arbitrary-ui/core/input/sidecar-options';
import { fileTypeOf, type DocumentPart } from '@arbitrary-ui/core/plugins';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import type { DocMessage, FilesMessage, ToHost } from '../protocol';

/** Says where an Alt+click on a value goes: a range for the host to select, the preview to reveal it in, or nowhere. */
export type SourceTarget =
	Extract<ToHost, { type: 'showInSource' }> | { reveal: Path } | undefined;

/** Holds what a message shows and what to tell the host about it. */
export interface Shown {
	/** Holds the document, less what the reader picked and the host's callbacks; unset where the preview keeps what it showed. */
	doc?: Pick<ViewerDoc, 'text' | 'auiOptions' | 'css'> & Partial<ViewerDoc>;
	/** Lists what to tell the host, in order. */
	replies: ToHost[];
	/** Says where each option comes from, for Save view to write an edit back into the folder entry that set it. */
	sources?: AuiSources;
	/** Says where an Alt+click on the value at `path` (at `range` in the shown text) goes. */
	sourceOf(range: TextRange | undefined, path: Path): SourceTarget;
}

/** Tells whether a file opens as what its bytes say (an image, a sound), not as its text. */
export const fromBytes = (name: string) => !!fileTypeOf(name)?.document;

/** Holds what a file opens as: its text, or a document read from its bytes with what its file states. */
interface Opened {
	text: string;
	value?: unknown;
	auiOptions?: AuiOptions;
	part?: DocumentPart;
}

/**
 * Turns a file's bytes into the text they show as: a document of what they say (a sound file's tags, with the
 * `companion` beside it joined, its lyrics), or their text in the encoding they're in (a BOM,
 * UTF-8, else the likeliest), as every host reads a data file. A document comes with what its file
 * states about how it shows (a workbook's number formats). `whole` reads every item of a big file
 * (FileFacts.whole); without it, a document says when it holds only the first (`part`). A
 * document read from bytes comes as its `value`, with no text: nothing here shows or selects in it,
 * and writing it as JSON for the viewer to parse back cost seconds on a million rows.
 */
async function openedOf(m: DocMessage, whole: boolean): Promise<Opened> {
	if (typeof m.text === 'string') return { text: m.text };
	if (!fromBytes(m.name))
		return { text: decodeBytes(m.text, navigator.language).text };
	const read = await readFile(
		new File([m.text], m.name, { lastModified: m.modified }),
		m.companion,
		navigator.language,
		{ whole }
	);
	return {
		text: '',
		value: read.value,
		auiOptions: read.auiOptions,
		part: read.part
	};
}

/**
 * Works out the options of the file a `doc` message carries, without the text's comments: the
 * shared Viewer lays those in from its own read. Its problems name each file where it was read.
 */
export const docOptions = (
	m: Pick<
		DocMessage,
		| 'name'
		| 'auiText'
		| 'folderAui'
		| 'schema'
		| 'schemaPath'
		| 'schemaFiles'
		| 'language'
	>
) =>
	documentOptions({
		aui: m.auiText,
		folders: m.folderAui,
		schema: m.schema,
		schemaFiles: m.schemaFiles,
		language: m.language,
		names: { data: m.name, schema: m.schemaPath }
	});

/**
 * Works out what one file shows, reading it from its bytes where it came as bytes; `whole` reads a
 * big file's every item. A file that can't be read shows nothing new, and the host is told why.
 */
export async function docShown(m: DocMessage, whole = false): Promise<Shown> {
	let opened: Opened;
	try {
		opened = await openedOf(m, whole);
	} catch (e) {
		return {
			replies: [{ type: 'unreadable', file: skipped(m.name, e) }],
			sourceOf: () => undefined
		};
	}
	const { problems, sources, ...fromSidecars } = docOptions(m);
	return {
		doc: {
			...fromSidecars,
			auiFiles: auiFilesUsed(sources),
			ownMasks: ownMasks(sources),
			fileOptions: opened.auiOptions,
			auiInvalid: !!readAui(m.auiText ?? '').invalid,
			schema: m.schema,
			schemaFiles: m.schemaFiles,
			text: opened.text,
			// Always named: the viewer keeps what a change leaves out, and a text file after a
			// image or a Parquet file would show the last one's value.
			value: opened.value,
			name: m.name,
			part: opened.part,
			css: m.css ?? '',
			savesView: m.savesView
		},
		replies: [{ type: 'problems', files: problems }],
		sources,
		sourceOf: (range, path) => {
			if (fromBytes(m.name)) return { reveal: path };
			return range && { type: 'showInSource', ...range };
		}
	};
}

/** Works out what files compared show (core's openTogether): Alt+click selects in the file a value came from. */
export function filesShown(m: FilesMessage): Shown {
	const together = openTogether(m.files, {
		folders: m.folderAui,
		inOrder: m.inOrder
	});
	return {
		doc: {
			text: together.text,
			...(together.name && { name: together.name }),
			auiOptions: together.optionsIn(m.language),
			// Always named: the viewer keeps what a change leaves out.
			fileOptions: together.statedIn(m.language),
			css: '',
			savesView: m.savesView ?? false,
			auiInvalid: together.auiInvalid,
			auiName: m.auiName,
			auiFiles: auiFilesUsed(together.optionSources),
			ownMasks: ownMasks(together.optionSources),
			...(together.rules && { rulesFrom: together.rules })
		},
		replies: [
			...(together.skipped.length
				? [{ type: 'skipped' as const, files: together.skipped }]
				: []),
			{ type: 'problems', files: together.problems }
		],
		sourceOf: (_, path) => {
			const hit = together.sourceAt(path);
			if (hit && fromBytes(m.files[hit.index].name)) return { reveal: path };
			return (
				hit?.range && { type: 'showInSource', file: hit.index, ...hit.range }
			);
		}
	};
}
