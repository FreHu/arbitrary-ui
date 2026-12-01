import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { Combined, InputFile } from '@arbitrary-ui/core/input/combine';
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
 * and the path in it; else (a row of a comparison, in every file) the path alone. Never a range: the
 * text they make together is the tag's, not the page's.
 */
export function inFile(
	path: Path,
	files: { input: readonly InputFile[]; combined: Combined }
): ShowInSourceDetail {
	for (const s of files.combined.sources) {
		const file = files.input[s.index].name;
		if (s.key === undefined) return { path, file };
		if (String(path[0]) === s.key) return { path: path.slice(1), file };
	}
	return { path };
}

/**
 * Turns a file's name and a path in it, as show-in-source names a value of files compared, into the
 * path in the document they make: inFile's way back. Without `file`, or one not among them, the path
 * is the document's already.
 */
export function inDocument(
	path: Path,
	file: string | undefined,
	files: { input: readonly InputFile[]; combined: Combined }
): Path {
	if (file === undefined) return path;
	const s = files.combined.sources.find(
		(s) => files.input[s.index].name === file
	);
	return s?.key === undefined ? path : [s.key, ...path];
}
