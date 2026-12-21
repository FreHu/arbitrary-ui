// Lists the files a markdown file can show in its place (`[x](data/a.csv "embed")`): those at and
// below its folder that show in place (embedsByName), by their paths from it. A host lists a folder by its
// path, as readInFolder's hosts do (`names`, undefined for a path that is no folder).
import { embedsByName } from '../infer/markdown/markdown-embeds';
import { extensionOf } from './file-name';
import { joinPath } from './folder-path';

/** Caps what a listing reads: a folder of thousands mustn't stall what is typed. */
const MAX_FILES = 500;
const MAX_FOLDERS = 200;
/** Names the folders never looked into: tools' own, and hidden ones. */
const SKIPPED = /^(?:\.|node_modules$)/;

/**
 * Lists the files the viewer reads at and below `dir` (`''` for the root), by their paths from
 * `dir`, nearest first, each folder's in name order. A name the viewer reads is a file; a name
 * without an extension is looked into, as a folder may be; any other is neither listed nor looked
 * into. Stops at a few hundred files or folders. With `every`, lists every name with an extension,
 * whatever reads it (a song, a shader), up to `max` files.
 */
export async function filesBelow(
	dir: string,
	names: (path: string) => Promise<string[] | undefined>,
	{ every = false, max = MAX_FILES }: { every?: boolean; max?: number } = {}
): Promise<string[]> {
	const found: string[] = [];
	const queue: string[] = [''];
	let folders = 0;
	const maxFolders = Math.max(MAX_FOLDERS, max / 2);
	while (queue.length && found.length < max && folders < maxFolders) {
		const below = queue.shift()!;
		folders++;
		const listed = await names(below ? joinPath(dir, below) : dir);
		for (const name of [...(listed ?? [])].sort()) {
			const path = below ? `${below}/${name}` : name;
			if (embedsByName(name) || (every && extensionOf(name))) found.push(path);
			else if (!name.includes('.') && !SKIPPED.test(name)) queue.push(path);
		}
	}
	// A folder looked into that wasn't one listed nothing; files beyond the cap go unlisted.
	return found.slice(0, max);
}
