import { folderPrefix, hasScheme, resolvedSegments } from '../infer/guards';
import { baseName } from './file-name';

/**
 * Finds the file a path in the data names, as a path from the root of the folder the reader opened
 * (`docs/img/flow.png`), or undefined when it names none there. `fileDir` is the data file's
 * folder from that root ('' at the root). As GitHub resolves a README's paths: relative to the
 * data file's folder, a leading `/` from the root, `..` as long as it stays inside the root. A
 * URL (`https:`, `data:`), a `//` address or a Windows path isn't one: the page reads only
 * from the folder the reader opened, and fetches nothing.
 */
export function folderPath(fileDir: string, path: string): string | undefined {
	const out = segmentsIn(fileDir, path);
	return out?.length ? out.join('/') : undefined;
}

/** Lists folderPath's segments, none for the root itself, or null when its `..` climb out of the root. */
function segmentsIn(
	fileDir: string,
	path: string
): string[] | null | undefined {
	const p = path.trim();
	if (!p || p.length > 1024 || hasScheme(p) || /^\/\/|[\n\\]/.test(p))
		return undefined;
	return resolvedSegments(fromRoot(fileDir, p), false) ?? null;
}

/** Returns the folder of a path from the root ('' at the root): `docs` for `docs/links.md`. */
export const folderOf = (path: string) => folderPrefix(path).slice(0, -1);

/** Joins a name to the folder `dir` ('' for the root): `docs` + `links.md` → `docs/links.md`. */
export const joinPath = (dir: string, name: string) =>
	dir ? `${dir}/${name}` : name;

/** Splits a path into its folder and name: `exports/orders.json` → `exports`, `orders.json`. */
export const splitPath = (path: string): [dir: string, name: string] => [
	folderOf(path),
	baseName(path)
];

/** Tells whether the folder `dir` ('' for the root) holds the file at `path`, at any depth. */
export const isInFolder = (dir: string, path: string | undefined) =>
	!!path && (dir === '' || path.startsWith(`${dir}/`));

/** Resolves a path from `fileDir`, or from the root when it starts with `/`. */
const fromRoot = (fileDir: string, path: string) =>
	path.startsWith('/') ? path : `${fileDir}/${path}`;

/**
 * Finds the path a link's address (`../assets/my%20image.png?v=2#top`) names, as a file name:
 * without its query and fragment, percent-escapes decoded. Undefined for an address that isn't
 * a path (`https:`, `mailto:`, `//host`) or doesn't decode.
 */
export function urlPath(href: string): string | undefined {
	const bare = href.trim().split('#')[0].split('?')[0];
	if (!bare || hasScheme(bare) || bare.startsWith('//')) return undefined;
	try {
		return decodeURIComponent(bare);
	} catch {
		return undefined;
	}
}

/** Says where a link leads in the opened folder (linkTarget). */
export type LinkTarget =
	| {
			/** Holds the path from the folder's root, '' for the root itself: a file or a folder, as written on disk. */
			path: string;
			/** Holds the heading the link names, decoded: `install` for `setup.md#install`. */
			fragment?: string;
	  }
	/** Marks a link whose `..` climb out of the opened folder. */
	| { outside: true };

/**
 * Finds where a link in a document opened from `fileDir` (as in folderPath) leads in the opened folder.
 * Undefined for an address that isn't a path in it (`https:`, `mailto:`, `//host`, a Windows path)
 * or doesn't decode.
 */
export function linkTarget(
	fileDir: string,
	href: string
): LinkTarget | undefined {
	const path = urlPath(href);
	if (path === undefined) return undefined;
	const at = segmentsIn(fileDir, path);
	if (at === undefined) return undefined;
	if (at === null) return { outside: true };
	return { path: at.join('/'), fragment: urlFragment(href) };
}

/** Returns the heading a link's address names after its `#`, decoded; undefined for none. */
export function urlFragment(href: string): string | undefined {
	const hash = href.indexOf('#');
	if (hash < 0) return undefined;
	try {
		return decodeURIComponent(href.slice(hash + 1)) || undefined;
	} catch {
		return undefined;
	}
}

/** Says what a path names in a folder, its letter case aside (inFolder). */
export type FolderMatch =
	/** Holds the one file or folder it names, as written in the folder's listing. */
	| { path: string }
	/** Lists the several it names in other letter cases when none matches its own: the reader picks. */
	| { several: string[] };

/**
 * Finds what `path` (from the root, as folderPath gives it) names in a folder, read from its listings
 * and not from the disk, so a path reads alike on every disk: the one written in its own letter
 * case wins; else the only one written in another; else, where a disk that tells case apart
 * holds several (`README.md` and `readme.md`), none, and which. Undefined when nothing matches.
 * `namesIn` lists a folder by its path from the root ('' for the root), undefined for no folder.
 */
export async function inFolder(
	path: string,
	namesIn: (dir: string) => Promise<readonly string[] | undefined>
): Promise<FolderMatch | undefined> {
	const look = lookedUp(path);
	let step = look.next();
	while (!step.done) step = look.next(await namesIn(step.value));
	return step.value;
}

/** Does what inFolder does in a folder whose files are all known: `files`, by their paths from the root. */
export function amongFiles(
	path: string,
	files: readonly string[]
): FolderMatch | undefined {
	const look = lookedUp(path);
	let step = look.next();
	while (!step.done) step = look.next(namesAmong(files, step.value));
	return step.value;
}

/** Lists the folder `dir` ('' for the root) of a folder that holds `files`, by their paths; undefined for no folder. */
export function namesAmong(
	files: readonly string[],
	dir: string
): string[] | undefined {
	const start = dir && `${dir}/`;
	const names = files.flatMap((f) =>
		f.startsWith(start) ? [f.slice(start.length).split('/')[0]] : []
	);
	return names.length ? [...new Set(names)] : undefined;
}

/** Looks `path` up as inFolder says, asking for the names in one folder after another. */
function* lookedUp(
	path: string
): Generator<string, FolderMatch | undefined, readonly string[] | undefined> {
	let found = [''];
	for (const part of path.split('/')) {
		const lower = part.toLowerCase();
		const next: string[] = [];
		for (const dir of found)
			for (const name of (yield dir) ?? [])
				if (name.toLowerCase() === lower)
					next.push(dir ? `${dir}/${name}` : name);
		if (!next.length) return undefined;
		found = next;
	}
	if (found.includes(path)) return { path };
	return found.length === 1 ? { path: found[0] } : { several: found.sort() };
}

/**
 * Reads the file a path in the data names (folderPath from `fileDir`), as the host's `read` gives it:
 * in its own letter case at once, else the one inFolder finds in another. Undefined for none,
 * or several in other cases. `read` gives undefined for no such file.
 */
export async function readInFolder<T>(
	fileDir: string,
	path: string,
	read: (path: string) => Promise<T | undefined>,
	namesIn: (dir: string) => Promise<readonly string[] | undefined>
): Promise<T | undefined> {
	const p = folderPath(fileDir, path);
	if (!p) return undefined;
	const exact = await read(p);
	if (exact !== undefined) return exact;
	const found = await inFolder(p, namesIn);
	return found && 'path' in found ? read(found.path) : undefined;
}
