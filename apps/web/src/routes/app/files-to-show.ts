import {
	combineFiles,
	type SkippedFile
} from '@arbitrary-ui/core/input/combine';
import { uncertain, type ReadFile } from '@arbitrary-ui/core/input/decode';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	FOLDER_LABELS,
	isLabelsFile,
	isSchemaOfAnother,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import type { Loaded } from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';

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
 * compare (see combineFiles). Labels files apply to the data rather than being data; a schema
 * describes the data dropped with it, and is data to look at alone. `folder` names them when they
 * are a folder's (its songs, played together). Where none reads, what shows stays.
 */
export function filesToShow(
	read: ReadFile[],
	unreadable: SkippedFile[] = [],
	folder?: string
): FilesShown {
	const misnamed = read.filter((f) => f.misnamed).map((f) => f.name);
	if (read.length === 0) return { misnamed, skipped: unreadable };
	const all = read.map((f) => ({ name: f.name, text: f.decoded.text }));
	const names = all.map((f) => f.name);
	const files = all.filter(
		(f) => !isLabelsFile(f.name) && !isSchemaOfAnother(f.name, names)
	);
	if (files.length === 0)
		return { misnamed, skipped: unreadable.length ? unreadable : undefined };
	const c = combineFiles([
		...files,
		...all.filter((f) => isLabelsFile(f.name))
	]);
	const skipped = [...unreadable, ...c.skipped];
	// One empty file opens as itself, to be written in; several make nothing to show.
	const oneEmpty = files.length === 1 && files[0].text === '';
	if (!c.text && !oneEmpty) return { misnamed, skipped };
	const compared = c.sources.length > 1;
	const folderLabels = c.labels.folders ?? [];
	const schema =
		files.length === 1
			? all.find((f) => f.name === sidecarNames(files[0].name).schema)?.text
			: undefined;
	return {
		misnamed,
		content: {
			text: c.text,
			auiOptions: c.auiOptions,
			labels: c.labels.byLanguage,
			ownLabels: c.labels.own,
			folderLabels,
			folderLabelNames: folderLabels.map(() => FOLDER_LABELS),
			schema
		},
		opened: read,
		openedFolder: folder,
		openedName: folder ?? files.map((f) => fileStem(f.name)).join(' + '),
		guessed: read.filter((f) => uncertain(f.decoded)),
		skipped,
		// One data file keeps its labels files as they are: their problems come with the rest beside it.
		comparedProblems: compared ? c.problems : [],
		comparison: compared
			? { files: read, text: c.text, auiOptions: c.auiOptions ?? '' }
			: undefined,
		aboutOpened: read.some((f) => f.value) ? c.text : undefined
	};
}
