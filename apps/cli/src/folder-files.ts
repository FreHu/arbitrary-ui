// Gives an exported page the folder its document is in, as the app gives it the folder it opened: every
// file at and below it, which the page carries those of its document names (exportParts).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { filesBelow } from '@arbitrary-ui/core/input/files-below';
import type { PageOptions } from '@arbitrary-ui/viewer/export/page';

/** Caps the files listed: a document at the top of a large tree mustn't read all of it. */
const MAX_FILES = 5000;

/** Lists a folder's names, or undefined when `path` is no folder. */
function namesIn(path: string): Promise<string[] | undefined> {
	try {
		return Promise.resolve(readdirSync(path));
	} catch {
		return Promise.resolve(undefined);
	}
}

/** Lists the files at and below `dir`, and reads each by its path from there. */
export async function folderOf(
	dir: string
): Promise<NonNullable<PageOptions['folder']>> {
	const files = await filesBelow(dir, namesIn, { every: true, max: MAX_FILES });
	return {
		files,
		read: (path) => {
			const full = join(dir, path);
			return Promise.resolve(
				statSync(full, { throwIfNoEntry: false })?.isFile()
					? new Uint8Array(readFileSync(full))
					: undefined
			);
		}
	};
}
