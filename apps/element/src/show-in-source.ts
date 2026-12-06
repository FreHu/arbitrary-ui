import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { Combined, InputFile } from '@arbitrary-ui/core/input/combine';
import {
	documentPath,
	sourceAt
} from '@arbitrary-ui/core/input/combined-source';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';

/**
 * Tells the page what an Alt+click on a value means: where it sits in `text`, and its path. In files
 * compared (`files`), the file it is in and its path there, with no range.
 */
export interface ShowInSourceDetail {
	/** Marks a value the text doesn't have (a column the options add). */
	range?: TextRange;
	path: Path;
	/** Names the file of `files` the value is in. */
	file?: string;
}

/**
 * Says where a value of files compared is: the file a path of the document they make leads into,
 * and the path in it (core's sourceAt); else (a row of a comparison, in every file) the path alone.
 * Never a range: the text they make together is the tag's, not the page's.
 */
export function inFile(
	path: Path,
	files: { input: readonly InputFile[]; combined: Combined }
): ShowInSourceDetail {
	const hit = sourceAt(files.combined, files.input, path);
	return hit ? { path: hit.path, file: hit.name } : { path };
}

/**
 * Turns a file's name and a path in it, as show-in-source names a value of files compared, into the
 * path in the document they make: inFile's way back. Without `file`, or one not among them, the path
 * is the document's already.
 */
export const inDocument = (
	path: Path,
	file: string | undefined,
	files: { input: readonly InputFile[]; combined: Combined }
): Path => documentPath(files.combined, files.input, file, path);
