// Takes a file's name from its path. Imports nothing, so the scripts load it in plain Node.

/** Returns the last part of a `/`-separated path: `orders.json` for `data/orders.json`. */
export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/**
 * Returns the name a file has in its folder: a comparison may show it by another, `north/orders.csv` or
 * `orders (Last commit).csv`. An aui file's `match` goes by this one.
 */
export const nameInFolder = (f: { name: string; path?: string }) =>
	baseName((f.path ?? f.name).replaceAll('\\', '/'));

/** Returns a file name without its last extension: `orders` for `orders.json`, `a.b` for `a.b.c`. */
export const fileStem = (name: string) => name.replace(/\.[^.]+$/, '');

/**
 * Finds where a name's extension starts, at its last dot: `name.length` for a name with none,
 * for a dotfile (`.gitignore`) and for a dot in a folder's name (`v1.2/README`).
 */
export function extensionStart(name: string): number {
	const dot = name.lastIndexOf('.');
	const slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
	return dot > slash + 1 ? dot : name.length;
}

/** Returns a name's extension in lower case, without the dot: `json` for `Orders.JSON`, '' for none or a dotfile. */
export const extensionOf = (name: string) =>
	name.slice(extensionStart(name) + 1).toLowerCase();
