// Maps a value of files compared (combineFiles) back to the file it came from, and back again:
// every host's Alt+click in a comparison goes to the file, not to the text the files make together.
import { readerKindOf } from '../infer/file-names';
import type { Path } from '../infer/aui';
import { locate, type TextFormat, type TextRange } from '../infer/locate';
import type { Combined, InputFile } from './combine';

/** Says where a value of files compared sits: in which file, at what path there, and where in its text. */
export interface SourceHit {
	/** Holds the file's place among the files compared. */
	index: number;
	name: string;
	/** Holds the value's path in that file. */
	path: Path;
	/** Holds where the value sits in the file's text; unset for a value the text doesn't have. */
	range: TextRange | undefined;
}

/** Picks the format a file's text is laid out in, by its name, for `locate`. */
function formatOfName(name: string): TextFormat {
	const kind = readerKindOf(name);
	if (kind === 'delimited') return 'csv';
	return kind ?? 'json';
}

/**
 * Maps a path in the document files make together to the file it leads into: under a file's key the
 * rest of the path is that file's; a file alone keeps the path as it is. Undefined off every file,
 * such as a row of a comparison, which every file has.
 */
export function sourceAt(
	combined: Pick<Combined, 'sources' | 'reading'>,
	files: readonly InputFile[],
	path: Path
): SourceHit | undefined {
	const { sources } = combined;
	const whole = sources.length === 1 && sources[0].key === undefined;
	const source = whole
		? sources[0]
		: sources.find((s) => s.key !== undefined && s.key === String(path[0]));
	if (!source) return undefined;
	const file = files[source.index];
	const rest = whole ? path : path.slice(1);
	return {
		index: source.index,
		name: file.name,
		path: rest,
		range: locate(file.text, rest, formatOfName(file.name), combined.reading)
	};
}

/**
 * Turns a file's name and a path in it into the path in the document the files make: sourceAt's way
 * back. Without `name`, or one not among them, the path is the document's already.
 */
export function documentPath(
	combined: Pick<Combined, 'sources'>,
	files: readonly InputFile[],
	name: string | undefined,
	path: Path
): Path {
	if (name === undefined) return path;
	const s = combined.sources.find((s) => files[s.index].name === name);
	return s?.key === undefined ? path : [s.key, ...path];
}
