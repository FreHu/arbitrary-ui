// Fakes for dropping a folder in a browser that only reads what is dropped: the older entries API, over plain files.

/** Builds a file or folder as the older entries API hands one over, over plain files. */
export type Tree = { [name: string]: string | Tree };
export function entryOf(name: string, node: string | Tree): FileSystemEntry {
	if (typeof node === 'string')
		return {
			name,
			isFile: true,
			isDirectory: false,
			file: (ok: (f: File) => void) => ok(new File([node], name))
		} as unknown as FileSystemEntry;
	const children = Object.entries(node).map(([n, c]) => entryOf(n, c));
	return {
		name,
		isFile: false,
		isDirectory: true,
		createReader: () => {
			// In batches, as Chromium hands over a hundred at a time, then an empty one.
			const batches = [children.slice(0, 1), children.slice(1), []];
			return {
				readEntries: (ok: (e: FileSystemEntry[]) => void) =>
					ok(batches.shift()!)
			};
		}
	} as unknown as FileSystemEntry;
}

/** A folder with data files, files that only open with them, a file nothing opens, and a folder to skip. */
export const handbook = entryOf('handbook', {
	'setup.md': '# Setup',
	'orders.json': '[]',
	'orders.aui.json': '{}',
	'photo.raw': 'x',
	docs: { 'deep.yaml': 'a: 1' },
	node_modules: { 'package.json': '{}' }
});
