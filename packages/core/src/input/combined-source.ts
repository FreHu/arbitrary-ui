// Maps a value of files compared (combineFiles) back to the file it came from, and back again:
// every host's Alt+click in a comparison goes to the file, not to the text the files make together.
import { readerKindOf } from '../infer/file-names';
import { placePath, type Path } from '../infer/aui';
import { androidStrings } from '../infer/formats/android-strings';
import { readToken } from '../infer/formats/token';
import { isPlainObject } from '../infer/guards';
import { stringify } from '../infer/json';
import { joinedKey, keySteps } from '../infer/plural-forms';
import { locate, type TextFormat, type TextRange } from '../infer/locate';
import { parseResponse } from '../infer/wire';
import type { Combined, InputFile } from './combine';
import { readPart } from './read-part';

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

/** Remembers the format of each file asked about: telling it may take reading the whole text. */
const formats = new WeakMap<InputFile, TextFormat>();

function formatOf(file: InputFile): TextFormat {
	const known = formats.get(file) ?? readFormat(file);
	formats.set(file, known);
	return known;
}

/** Picks the format a file's text is laid out in, by its name or as a token, for `locate`. */
function readFormat({ name, text }: InputFile): TextFormat {
	const kind = readerKindOf(name);
	if (kind === 'delimited') return 'csv';
	if (kind && kind !== 'json') return kind;
	if (readToken(text)) return 'jwt';
	// A table in a `.txt`, or in a file whose name says no format, is told by its text.
	return !kind && parseResponse(text, name).csv ? 'csv' : 'json';
}

/** Tells whether `value` holds something at `path`. */
const holds = (value: unknown, path: Path): boolean =>
	path.reduce<{ at: unknown } | undefined>(
		(v, step) => {
			if (Array.isArray(v?.at))
				return Number(step) in v.at ? { at: v.at[Number(step)] } : undefined;
			return isPlainObject(v?.at) && Object.hasOwn(v.at, step)
				? { at: v.at[step] }
				: undefined;
		},
		{ at: value }
	) !== undefined;

/**
 * Maps a path in the document files make together to the file it leads into: at a file's place the
 * rest of the path is that file's; a file alone keeps the path as it is. Where files of one language
 * make one tree, it is the last that has the text, whose text shows. Undefined off every file, such as
 * a row of a comparison, which every file has, or a language of several files.
 */
export function sourceAt(
	combined: Pick<Combined, 'sources' | 'reading'>,
	files: readonly InputFile[],
	path: Path
): SourceHit | undefined {
	const { sources } = combined;
	const whole = sources.length === 1 && sources[0].key === undefined;
	const found = whole
		? { source: sources[0], rest: path }
		: partAt(sources, files, path);
	if (!found) return undefined;
	const { source, rest } = found;
	const file = files[source.index];
	return {
		index: source.index,
		name: file.name,
		path: rest,
		range: locate(file.text, rest, formatOf(file), combined.reading)
	};
}

/** Finds the file a path of a comparison leads into, and the path in it. */
function partAt(
	sources: Combined['sources'],
	files: readonly InputFile[],
	path: Path
) {
	const under = sources.flatMap((source) => {
		if (source.key === undefined) return [];
		const place = placePath(source);
		if (!place.every((p, i) => i < path.length && p === String(path[i])))
			return [];
		const inside = path.slice(place.length);
		const rest = source.android
			? (androidStrings(files[source.index].text)?.places.get(
					joinedKey(inside.map(String))
				) ?? [])
			: [...(source.root === undefined ? [] : [source.root]), ...inside];
		return [{ source, place: source, inside, rest }];
	});
	if (under.length < 2) return under[0];
	return path.length < 2
		? undefined
		: under.findLast((u) =>
				holds(readPart(files[u.source.index], u.place), u.inside)
			);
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
	if (s?.key === undefined) return path;
	if (s.android) {
		const { places = [] } = androidStrings(files[s.index].text) ?? {};
		const at = stringify(path);
		const found = [...places].find(([, p]) => stringify(p) === at);
		return [s.key, ...(found ? keySteps(found[0]) : [])];
	}
	return [
		...placePath(s),
		...(s.root !== undefined && s.root === String(path[0])
			? path.slice(1)
			: path)
	];
}
