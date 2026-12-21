// Orders a build's files for moving them over a served folder: what nothing imports by name (hashed
// chunks and assets, in subfolders) first, the entry files at the top last, so a page loaded
// meanwhile gets the old entry with its old chunks, or the new one with every chunk it imports.

/** Sorts paths (`/` or `\` between folders) deepest first, then by name. */
export const swapOrder = (paths: readonly string[]): string[] => {
	const depth = (p: string) => p.split(/[\\/]/).length;
	return [...paths].sort((a, b) => depth(b) - depth(a) || a.localeCompare(b));
};
