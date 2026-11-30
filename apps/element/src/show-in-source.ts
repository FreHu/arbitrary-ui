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
