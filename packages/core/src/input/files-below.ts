// Lists the files a markdown file can show in its place (`[x](data/a.csv "embed")`): those at and
// below its folder that show in place (embedsByName), by their paths from it. A host lists a folder by its
// path, as readInFolder's hosts do (`names`, undefined for a path that is no folder).
import { embedsByName } from '../infer/markdown/markdown-embeds';
import { extensionOf } from './file-name';
import { walkBelow } from './walk-below';

/**
 * Lists the files the viewer reads at and below `dir`, as walkBelow does: a few hundred. With `every`, lists
 * every name with an extension, whatever reads it (a song, a shader), up to `max` files.
 */
export const filesBelow = (
	dir: string,
	names: (path: string) => Promise<string[] | undefined>,
	{ every = false, max }: { every?: boolean; max?: number } = {}
): Promise<string[]> =>
	walkBelow(
		dir,
		names,
		(name) => embedsByName(name) || (every && !!extensionOf(name)),
		max
	);
