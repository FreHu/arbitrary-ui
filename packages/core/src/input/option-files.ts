// Finds the files an aui file's options use: a schema, and a path its formulas link to or show. Its words (a label, a
// description, a note, a comment) may mention a file, which is none of them.
import { OPTIONS, isOptionName } from '../infer/aui-options';
import { entriesOf, schemaOf } from '../infer/file-settings';
import { isPlainObject } from '../infer/guards';
import { formatValue } from '../infer/values';
import { drawsFile, type FolderFiles } from './document-files';
import { urlPath } from './folder-path';

/** Matches a text in quotes in a formula. */
const QUOTED = /'([^']*)'|"([^"]*)"/g;

/** Says what a file options use is: a schema, whatever its name, one a formula has the page draw, or one it links to. */
export type OptionFile = 'schema' | 'shown' | 'linked';

/**
 * Lists the files among `files` that options use, read from the folder `dir`: an aui file as written or as read, its
 * `files` entries among it. A formula names one by a whole text in quotes: `'img/up.png'`, `'guide.md#L' + line`.
 */
export function optionFiles(
	options: unknown,
	dir: string,
	files: FolderFiles
): Map<string, OptionFile> {
	const out = new Map<string, OptionFile>();
	const add = (path: string | undefined, as: OptionFile) => {
		const found = files.at(dir, path);
		const known = found && out.get(found);
		if (found && known !== 'schema' && !(known && as === 'linked'))
			out.set(found, as);
		return found;
	};
	const formulas = (v: unknown, links: boolean) => {
		if (isPlainObject(v)) for (const f of Object.values(v)) formulas(f, links);
		else if (typeof v === 'string')
			for (const [, single, double] of v.matchAll(QUOTED)) {
				const text = single ?? double;
				// A path any other formula gives is text on the page, unless it draws the file.
				if (
					!links
					&& !drawsFile(formatValue(undefined, text, undefined, {}).kind)
				)
					continue;
				const as = links ? 'linked' : 'shown';
				if (add(text, as) === undefined) add(urlPath(text), as);
			}
	};
	const inFile = (file: unknown) => {
		if (!isPlainObject(file)) return;
		add(schemaOf(file), 'schema');
		for (const field of Object.values(file))
			if (isPlainObject(field))
				for (const [name, value] of Object.entries(field))
					if (isOptionName(name) && OPTIONS[name].formula)
						formulas(value, name === 'link');
	};
	inFile(options);
	for (const entry of entriesOf(options)) inFile(entry);
	return out;
}
