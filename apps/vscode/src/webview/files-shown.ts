// Works out what a `files` message shows, the files compared, without VS Code's API or a mounted
// viewer: main.ts tells the host what it says and mounts what shows.
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import {
	auiFilesUsed,
	ownMasks
} from '@arbitrary-ui/core/input/sidecar-options';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { DocShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import type { FilesMessage } from '../protocol';

/** Holds what files compared show (core's openTogether), with the ones left out. */
export type FilesShown = Omit<
	Extract<DocShown<TextRange & { file: number }>, { unreadable?: undefined }>,
	'sources'
> & {
	/** Says nothing: Save view writes a comparison's edits into one file. */
	sources?: undefined;
	skipped: SkippedFile[];
};

/** Works out what files compared show: Alt+click selects in the file a value came from. */
export function filesShown(m: FilesMessage): FilesShown {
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
			auiInvalid: together.auiInvalid,
			auiName: m.auiName,
			auiFiles: auiFilesUsed(together.optionSources),
			ownMasks: ownMasks(together.optionSources),
			...(together.rules && { rulesFrom: together.rules })
		},
		skipped: together.skipped,
		problems: together.problems,
		sourceOf: (_, path) => {
			const hit = together.sourceAt(path);
			if (hit && m.files[hit.index].fromBytes) return { reveal: path };
			return hit?.range && { file: hit.index, ...hit.range };
		}
	};
}
