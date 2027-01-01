// Follows a link in a document to a path (`setup.md#install`, `../README.md`, `/docs/`), for every host: finds what
// it leads to, then has the host open it or says why it stays shut. In two steps, as a host's files and its viewer may
// be in two halves (DeepSeek Harness).
import { fileTypeOf } from '../plugins';
import { baseName } from './file-name';
import { inFolder, linkTarget, type FolderMatch } from './folder-path';
import { isBinaryFile } from './sidecar';

/** Says what a link leads to. Paths are from the opened folder's root, as its listing writes them. */
export type LinkPlace =
	| { kind: 'file'; path: string; fragment?: string }
	/** Holds '' for the opened folder itself. */
	| { kind: 'folder'; path: string }
	/** Holds no path where the link's address can't be one (a Windows path). */
	| { kind: 'missing'; path?: string; fragment?: string }
	/** Lists the files it could be, when it is written in the letter case of none. */
	| { kind: 'several'; paths: string[] }
	/** Marks a link that climbs out of the opened folder, or whose path leads out of it on disk. */
	| { kind: 'outside' };

/** Reads the opened folder. */
export interface LinkDisk {
	/** Finds a path in the folder's listings, its letter case aside (core's inFolder). */
	find: (path: string) => Promise<FolderMatch | undefined>;
	/** Says what is at a path; undefined for nothing. */
	kindAt: (path: string) => Promise<'file' | 'folder' | 'outside' | undefined>;
}

/** Finds what a link in a document in `fileDir` ('' at the root) leads to, alike on a disk that tells letter case apart and one that doesn't. */
export async function placeOfLink(
	fileDir: string,
	href: string,
	disk: LinkDisk
): Promise<LinkPlace> {
	const target = linkTarget(fileDir, href);
	if (!target) return { kind: 'missing' };
	if ('outside' in target) return { kind: 'outside' };
	if (!target.path) return { kind: 'folder', path: '' };
	const found = await disk.find(target.path);
	if (found && 'several' in found)
		return { kind: 'several', paths: found.several };
	const path = found?.path ?? target.path;
	const kind = await disk.kindAt(path);
	if (kind === 'outside') return { kind };
	if (kind === 'folder') return { kind, path };
	const { fragment } = target;
	return {
		kind: kind ?? 'missing',
		path,
		...(fragment !== undefined && { fragment })
	};
}

/** Has `names`, which lists a folder by its path, list each one once: for many links looked up together. */
function listedOnce(
	names: (dir: string) => Promise<readonly string[] | undefined>
): typeof names {
	const listed = new Map<string, ReturnType<typeof names>>();
	return (dir) => {
		let found = listed.get(dir);
		if (!found) listed.set(dir, (found = names(dir)));
		return found;
	};
}

/**
 * Finds what each of `hrefs`, links in a document in `fileDir`, leads to, as following it would (placeOfLink): for a
 * list of them. `names` lists a folder by its path from the root, and `kindAt` is LinkDisk's.
 */
export function placesOfLinks(
	fileDir: string,
	hrefs: readonly string[],
	names: (dir: string) => Promise<readonly string[] | undefined>,
	kindAt: LinkDisk['kindAt']
): Promise<LinkPlace[]> {
	const once = listedOnce(names);
	const disk: LinkDisk = { find: (path) => inFolder(path, once), kindAt };
	return Promise.all(hrefs.map((href) => placeOfLink(fileDir, href, disk)));
}

/**
 * Says how making a missing file went: made and opened, the folder not letting the app write, or
 * the browser's error.
 */
export type Created = { made: true } | { refused: true } | { error: string };

/** Says why a link opened nothing in the viewer. */
export type LinkShut =
	/** Describes a folder: `revealed` where the host showed it in its own list of files, else folders don't open. */
	| { folder: true; revealed?: boolean }
	/**
	 * Describes a file not in the opened folder in any letter case; `create` where the host can write there, which
	 * makes the file and opens it, resolving to how that went.
	 */
	| { missing: true; create?: () => Promise<Created> }
	/**
	 * Describes a file not in its own letter case, and in several others (`README.md` and `readme.md`, on a disk
	 * that tells them apart): their paths from the opened folder's root, for the reader to pick.
	 */
	| { several: string[] }
	/** Marks a path that is there, but not a file the host opens (`backup.zip`). */
	| { notShown: true }
	/** The path climbs out of the opened folder. */
	| { outside: true };

/** Says what a host does with each thing a link can lead to. All are required: a host that does nothing says so. */
export interface LinkHost<Opened> {
	/** Opens a file the viewer shows, at the heading `fragment` names. */
	open: (path: string, fragment?: string) => Promise<Opened>;
	/** Opens a file the viewer can't show (an archive, a program), in an editor of the host's own. */
	openOther: 'never' | ((path: string, fragment?: string) => Promise<Opened>);
	/** Shows a folder in the host's own list of files; resolves to whether it did. */
	showFolder: 'never' | ((path: string) => Promise<boolean>);
	/** Gives what makes a missing text file and opens it; undefined where this one can't be made. */
	makeMissing:
		| 'never'
		| ((
				path: string,
				fragment?: string
		  ) => (() => Promise<Created>) | undefined);
}

/** Tells whether an empty file of this name would open: one of a kind read from its bytes (`song.mp3`, `talk.pdf`) is broken. */
const opensEmpty = (name: string) =>
	!isBinaryFile(name) && !fileTypeOf(name)?.document;

/** Has the host open what a link leads to; else says why it stays shut. */
export async function followPlace<Opened>(
	place: LinkPlace,
	host: LinkHost<Opened>
): Promise<Opened | LinkShut> {
	switch (place.kind) {
		case 'outside':
			return { outside: true };
		case 'several':
			return { several: place.paths };
		case 'folder': {
			const shown =
				host.showFolder !== 'never' && (await host.showFolder(place.path));
			return { folder: true, ...(shown && { revealed: true }) };
		}
		case 'missing': {
			const { path, fragment } = place;
			const create =
				path !== undefined
				&& host.makeMissing !== 'never'
				&& opensEmpty(baseName(path))
				&& host.makeMissing(path, fragment);
			return { missing: true, ...(create && { create }) };
		}
		case 'file': {
			const { path, fragment } = place;
			if (!isBinaryFile(baseName(path))) return host.open(path, fragment);
			return host.openOther === 'never'
				? { notShown: true }
				: host.openOther(path, fragment);
		}
	}
}

/** Follows a link in a document in `fileDir`: placeOfLink, then followPlace. */
export const followLink = async <Opened>(
	fileDir: string,
	href: string,
	disk: LinkDisk,
	host: LinkHost<Opened>
): Promise<Opened | LinkShut> =>
	followPlace(await placeOfLink(fileDir, href, disk), host);
