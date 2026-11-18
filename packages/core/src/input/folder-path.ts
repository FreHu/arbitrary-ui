/**
 * The file a path in the data names, as a path from the root of the folder the reader opened
 * (`docs/img/flow.png`), or undefined when it names none there. `fileDir` is the data file's
 * folder from that root ('' at the root). As GitHub resolves a README's paths: relative to the
 * data file's folder, a leading `/` from the root, `..` as long as it stays inside the root. A
 * URL (`https:`, `data:`), a `//` address or a Windows path isn't one: the page reads only
 * from the folder the reader opened, and fetches nothing.
 */
export function folderPath(fileDir: string, path: string): string | undefined {
	const p = path.trim();
	if (!p || p.length > 1024 || /^[a-z][a-z0-9+.-]*:|^\/\/|[\n\\]/i.test(p))
		return undefined;
	const out: string[] = [];
	for (const part of (p.startsWith('/') ? p : `${fileDir}/${p}`).split('/')) {
		if (!part || part === '.') continue;
		if (part === '..') {
			if (!out.length) return undefined;
			out.pop();
		} else out.push(part);
	}
	return out.length ? out.join('/') : undefined;
}

/** The folder of a path from the root ('' at the root): `docs` for `docs/links.md`. */
export const folderOf = (path: string) =>
	path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';

/**
 * The path a link's address (`../assets/my%20image.png?v=2#top`) names, as a file name has it:
 * without its query and fragment, percent-escapes decoded. Undefined for an address that isn't
 * a path (`https:`, `mailto:`, `//host`) or doesn't decode.
 */
export function urlPath(href: string): string | undefined {
	const bare = href.trim().split('#')[0].split('?')[0];
	if (!bare || /^[a-z][a-z0-9+.-]*:/i.test(bare) || bare.startsWith('//'))
		return undefined;
	try {
		return decodeURIComponent(bare);
	} catch {
		return undefined;
	}
}

/** Where a link leads in the opened folder (linkTarget). */
export type LinkTarget =
	| {
			/** From the folder's root, '' for the root itself: a file or a folder, as the disk has it. */
			path: string;
			/** The heading the link names, decoded: `install` for `setup.md#install`. */
			fragment?: string;
	  }
	/** Its `..` climb out of the opened folder. */
	| { outside: true };

/**
 * Where a link in a document opened from `fileDir` (as in folderPath) leads in the opened folder.
 * Undefined for an address that isn't a path in it (`https:`, `mailto:`, `//host`, a Windows path)
 * or doesn't decode.
 */
export function linkTarget(
	fileDir: string,
	href: string
): LinkTarget | undefined {
	const path = urlPath(href);
	if (path === undefined) return undefined;
	const fragment = urlFragment(href);
	const at = folderPath(fileDir, path);
	if (at) return { path: at, fragment };
	if (/[\n\\]/.test(path) || path.length > 1024) return undefined;
	// folderPath names nothing for the root itself (`./` at the top, `/`) nor above it.
	return climbsOut(fileDir, path) ? { outside: true } : { path: '', fragment };
}

/** The heading a link's address names after its `#`, decoded; undefined for none. */
function urlFragment(href: string): string | undefined {
	const hash = href.indexOf('#');
	if (hash < 0) return undefined;
	try {
		return decodeURIComponent(href.slice(hash + 1)) || undefined;
	} catch {
		return undefined;
	}
}

/** Whether a path's `..` climb above the opened folder's root. */
function climbsOut(fileDir: string, path: string): boolean {
	let depth = 0;
	const from = path.startsWith('/') ? path : `${fileDir}/${path}`;
	for (const part of from.split('/')) {
		if (!part || part === '.') continue;
		depth += part === '..' ? -1 : 1;
		if (depth < 0) return true;
	}
	return false;
}

/** What a path names in a folder, its letter case aside (inFolder). */
export type FolderMatch =
	/** The one file or folder it names, as the folder's listing writes it. */
	| { path: string }
	/** None in its own letter case, and these several in others: the reader picks. */
	| { several: string[] };

/**
 * What `path` (from the root, as folderPath gives it) names in a folder, read from its listings
 * and not from the disk, so a path reads alike on every disk: the one written in its own letter
 * case wins; else the only one written in another; else, where a disk that tells case apart
 * holds several (`README.md` and `readme.md`), none, and which. Undefined when nothing matches.
 * `namesIn` lists a folder by its path from the root ('' for the root), undefined for no folder.
 */
export async function inFolder(
	path: string,
	namesIn: (dir: string) => Promise<readonly string[] | undefined>
): Promise<FolderMatch | undefined> {
	let found = [''];
	for (const part of path.split('/')) {
		const lower = part.toLowerCase();
		const next: string[] = [];
		for (const dir of found)
			for (const name of (await namesIn(dir)) ?? [])
				if (name.toLowerCase() === lower)
					next.push(dir ? `${dir}/${name}` : name);
		if (!next.length) return undefined;
		found = next;
	}
	if (found.includes(path)) return { path };
	return found.length === 1 ? { path: found[0] } : { several: found.sort() };
}
