// Finds where an Alt+clicked value of a comparison sits: in which of the files, and where in its text.
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import {
	locate,
	type TextFormat,
	type TextRange
} from '@arbitrary-ui/core/infer/locate';
import type { Combined, InputFile } from '@arbitrary-ui/core/input/combine';

function formatOfName(name: string): TextFormat {
	const kind = readerKindOf(name);
	if (kind === 'delimited') return 'csv';
	return kind ?? 'json';
}

/**
 * Maps a path in the combined document to the file (its index among `files`) and the range in its own
 * text: under a file's key the rest of the path is that file's. Undefined off every file.
 */
export function sourceAt(
	combined: Pick<Combined, 'sources'>,
	files: InputFile[],
	path: Path
): { index: number; range: TextRange | undefined } | undefined {
	const { sources } = combined;
	const whole = sources.length === 1 && sources[0].key === undefined;
	const source = whole ? sources[0] : sources.find((s) => s.key === path[0]);
	if (!source) return undefined;
	const file = files[source.index];
	const rest = whole ? path : path.slice(1);
	return {
		index: source.index,
		range: locate(file.text, rest, formatOfName(file.name))
	};
}
