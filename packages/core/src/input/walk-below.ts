// Walks a folder for the files at and below it. Imports little, for a host half that bundles no reader.
import { joinPath } from './folder-path';

/** Caps what a listing reads: a folder of thousands mustn't stall what is typed. */
const MAX_FILES = 500;
const MAX_FOLDERS = 200;
/** Holds how many files a listing for an export goes to, which only runs when asked for. */
export const MAX_EXPORTED = 5000;
/** Names the folders never looked into: tools' own, and hidden ones. */
export const SKIPPED = /^(?:\.|node_modules$)/;

/**
 * Lists the files at and below `dir` (`''` for the root) whose name is `wanted`, by their paths from `dir`,
 * nearest first, each folder's in name order. A name without an extension is looked into, as a folder may
 * be; any other is neither listed nor looked into. Stops at `max` files.
 */
export async function walkBelow(
	dir: string,
	names: (path: string) => Promise<string[] | undefined>,
	wanted: (name: string) => boolean,
	max = MAX_FILES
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
			if (wanted(name)) found.push(path);
			else if (!name.includes('.') && !SKIPPED.test(name)) queue.push(path);
		}
	}
	// A folder looked into that wasn't one listed nothing; files beyond the cap go unlisted.
	return found.slice(0, max);
}
