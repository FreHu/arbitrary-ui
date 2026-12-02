import {
	combineFiles,
	type SkippedFile
} from '@arbitrary-ui/core/input/combine';
import { uncertain, type ReadFile } from '@arbitrary-ui/core/input/decode';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	isAuiFile,
	isSchemaOfAnother,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { Loaded } from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';

/**
 * Names files opened together in a line: two by both names ("a + b"), more by the first and how many
 * others ("a and 10 more files"), so a gallery of a folder's pictures doesn't fill the title bar.
 */
export function namesTogether(names: readonly string[]): string {
	if (names.length <= 2) return names.join(' + ');
	const count = names.length - 1;
	return t('app.openedWithMore', {
		first: names[0],
		count,
		n: formatCount(count, undefined)
	});
}

/** Holds a document's text and what came beside it: an example's, a file's, files opened together. */
export type Content = Omit<Loaded, 'file' | 'unreadable'>;

/** Says what files opened or dropped together show. */
export type FilesShown = {
	/** Lists the files opened as what their bytes are, not what their names say. */
	misnamed: string[];
} & (
	| {
			/** Lists what couldn't be read; unset where the list shown stays as it is. */
			skipped?: SkippedFile[];
	  }
	| {
			/** Holds the document they make, and what came beside it. */
			content: Content;
			opened: ReadFile[];
			openedFolder?: string;
			openedName: string;
			guessed: ReadFile[];
			skipped: SkippedFile[];
			comparedProblems: SkippedFile[];
			comparison?: Compared;
			aboutOpened?: string;
	  }
);

/**
 * Decides what files opened or dropped together show: one file as itself, several as one document to
 * compare (see combineFiles). Aui files apply to the data rather than being data; a schema
 * describes the data dropped with it, and is data to look at alone. `folder` names them when they
 * are a folder's (its songs, played together); `folderAui` holds the `aui.json` files above them in
 * the opened folder, nearest first. Where none reads, what shows stays.
 */
export function filesToShow(
	read: ReadFile[],
	unreadable: SkippedFile[] = [],
	folder?: string,
	folderAui: FolderAui[] = []
): FilesShown {
	const misnamed = read.filter((f) => f.misnamed).map((f) => f.name);
	if (read.length === 0) return { misnamed, skipped: unreadable };
	const all = read.map((f) => ({ name: f.name, text: f.decoded.text }));
	const names = all.map((f) => f.name);
	const files = all.filter(
		(f) => !isAuiFile(f.name) && !isSchemaOfAnother(f.name, names)
	);
	if (files.length === 0)
		return { misnamed, skipped: unreadable.length ? unreadable : undefined };
	const c = combineFiles([...files, ...all.filter((f) => isAuiFile(f.name))]);
	const skipped = [...unreadable, ...c.skipped];
	// One empty file opens as itself, to be written in; several make nothing to show.
	const oneEmpty = files.length === 1 && files[0].text === '';
	if (!c.text && !oneEmpty) return { misnamed, skipped };
	const compared = c.sources.length > 1;
	const schema =
		files.length === 1
			? all.find((f) => f.name === sidecarNames(files[0].name).schema)?.text
			: undefined;
	return {
		misnamed,
		content: {
			text: c.text,
			auiText: c.auiText,
			...(folderAui.length && { folderAui }),
			...(c.parts && { parts: c.parts }),
			schema
		},
		opened: read,
		openedFolder: folder,
		openedName: folder ?? namesTogether(files.map((f) => fileStem(f.name))),
		guessed: read.filter((f) => uncertain(f.decoded)),
		skipped,
		comparedProblems: c.problems,
		comparison: compared
			? { files: read, text: c.text, auiText: c.auiText ?? '' }
			: undefined,
		aboutOpened: read.some((f) => f.value) ? c.text : undefined
	};
}
