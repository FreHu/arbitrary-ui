// Reads folders on disk, for every command. An exported page gets the folder its document is in, as the app gives
// it the folder it opened: every file at and below it, of which the page carries those its document names (exportParts).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { filesBelow } from '@arbitrary-ui/core/input/files-below';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	folderOf as folderPart,
	joinPath,
	readInFolder
} from '@arbitrary-ui/core/input/folder-path';
import { FOLDER_AUI, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import type { FolderReader } from '@arbitrary-ui/core/input/read-beside';
import type { ReadBytes } from '@arbitrary-ui/core/input/text-in';
import type { PageOptions } from '@arbitrary-ui/viewer/export/page';

/** Caps the files listed: a document at the top of a large tree mustn't read all of it. */
const MAX_FILES = 5000;

/** Lists a folder's names, or undefined when `path` is no folder. */
export function namesIn(path: string): Promise<string[] | undefined> {
	try {
		return Promise.resolve(readdirSync(path));
	} catch {
		return Promise.resolve(undefined);
	}
}

/** Reads a folder on disk. A path may reach anywhere the user can read: the command runs as them. */
export const fsReader = (dir: string): FolderReader => ({
	read: (path) => {
		const full = join(dir, path);
		return Promise.resolve(
			statSync(full, { throwIfNoEntry: false })?.isFile()
				? new Uint8Array(readFileSync(full))
				: undefined
		);
	}
});

/**
 * Reads the files a document in `dir` names, as the app finds them in the folder it opened (readInFolder): one
 * written in another letter case too, on a disk that tells case apart as on one that doesn't.
 */
export const namedIn =
	(dir: string): ReadBytes =>
	(path) =>
		readInFolder('', path, fsReader(dir).read, (below) =>
			namesIn(join(dir, below))
		);

/**
 * Lists the files at and below `dir`, and reads each by its path from there. `named` are files a document there
 * names that were read (withEmbeds): listed too, with what lies beside them, where the list lacks them, as in another
 * letter case or past its limit.
 */
export async function folderOf(
	dir: string,
	named: readonly string[] = []
): Promise<NonNullable<PageOptions['folder']>> {
	const files = await filesBelow(dir, namesIn, { every: true, max: MAX_FILES });
	const read = namedIn(dir);
	const listed = new Set(files);
	for (const path of named) {
		if (listed.has(path)) continue;
		listed.add(path);
		const { aui, css, schema } = sidecarNames(baseName(path));
		for (const name of [aui, css, schema, FOLDER_AUI]) {
			const beside = joinPath(folderPart(path), name);
			if (!listed.has(beside) && (await read(beside))) listed.add(beside);
		}
	}
	return { files: [...listed], read };
}
