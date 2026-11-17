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
