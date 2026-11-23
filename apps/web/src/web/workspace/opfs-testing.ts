// Builds folders for specs in the browser's private file system (OPFS): the same handles a
// picked folder gives, with no picker to answer.

/** Empties the folder `name` at the top of OPFS, making it when missing, and returns it. */
export async function freshFolder(
	name: string
): Promise<FileSystemDirectoryHandle> {
	const opfs = await navigator.storage.getDirectory();
	await opfs.removeEntry(name, { recursive: true }).catch(() => {});
	return opfs.getDirectoryHandle(name, { create: true });
}

/** Writes `content` as the file `name` in `dir`, over any there, and returns its handle. */
export async function writeFile(
	dir: FileSystemDirectoryHandle,
	name: string,
	content: string | Uint8Array<ArrayBuffer>
): Promise<FileSystemFileHandle> {
	const h = await dir.getFileHandle(name, { create: true });
	const w = await h.createWritable();
	await w.write(content);
	await w.close();
	return h;
}

/** Writes each of `files` under `dir` by its path (`docs/a.json`), making the folders on the way. */
export async function writeFiles(
	dir: FileSystemDirectoryHandle,
	files: Record<string, string>
): Promise<void> {
	for (const [path, text] of Object.entries(files)) {
		const parts = path.split('/');
		let at = dir;
		for (const p of parts.slice(0, -1))
			at = await at.getDirectoryHandle(p, { create: true });
		await writeFile(at, parts.at(-1)!, text);
	}
}
