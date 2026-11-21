// Gives access to a folder on disk, through the browser's File System Access handles: its data files, and
// reading and writing the text beside them.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	catalogLanguage,
	dataStem,
	isDataFile,
	isThemeFile,
	labelsLanguage,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	readBeside,
	readFolderLabels as readFolderLabelsIn,
	type Beside,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';

export interface FolderFile {
	/** Holds the path from the folder, segments joined with `/`: `exports/orders.json`. */
	path: string;
	name: string;
	handle: FileSystemFileHandle;
	/** Holds the folder it sits in, where its hints and CSS go. */
	dir: FileSystemDirectoryHandle;
}

/** Matches folders never worth walking into: dependencies, version control, hidden tools. */
const SKIP = /^(node_modules|\..*)$/;

/** Sets how far a folder is listed: a folder opened by mistake (a home directory) mustn't walk the whole disk. */
export const LIST_LIMITS = { files: 1000, depth: 4 } as const;

interface Limits {
	maxFiles?: number;
	maxDepth?: number;
	/** Collects the paths of subfolders with nothing in them. */
	emptyDirs?: string[];
	/** Collects the subfolders that couldn't be listed (a junction Windows refuses), with why. */
	unlisted?: SkippedFile[];
	/** Collects the subfolders left unlisted at `maxDepth`, by path. */
	deeper?: string[];
	/** Notes that files were left out at `maxFiles`. */
	capped?: { reached: boolean };
	/** Hears how many entries (files and folders) the walk has seen so far, every few dozen. */
	progress?: (seen: number) => void;
}

/** Sets how many entries a walk sees between two progress reports. */
const PROGRESS_EVERY = 25;

/**
 * Lists the folder's files that `accept` takes, sorted by path. Stops at `maxFiles` and `maxDepth`
 * (LIST_LIMITS unless given).
 */
async function walkFiles(
	root: FileSystemDirectoryHandle,
	accept: (name: string) => boolean,
	{
		maxFiles = LIST_LIMITS.files,
		maxDepth = LIST_LIMITS.depth,
		emptyDirs,
		unlisted,
		deeper,
		capped,
		progress
	}: Limits = {}
): Promise<FolderFile[]> {
	const out: FolderFile[] = [];
	let seen = 0;
	const walk = async (
		dir: FileSystemDirectoryHandle,
		prefix: string,
		depth: number
	) => {
		if (!prefix) return list(dir, prefix, depth);
		try {
			await list(dir, prefix, depth);
		} catch (e) {
			// One subfolder refused costs only itself; the folder itself refused fails the walk.
			unlisted?.push({
				name: prefix.slice(0, -1),
				error: messageOf(e)
			});
		}
	};
	const list = async (
		dir: FileSystemDirectoryHandle,
		prefix: string,
		depth: number
	) => {
		let empty = true;
		for await (const h of dir.values()) {
			empty = false;
			if (++seen % PROGRESS_EVERY === 0) progress?.(seen);
			if (out.length >= maxFiles) {
				if (capped) capped.reached = true;
				return;
			}
			if (h.kind === 'file') {
				if (accept(h.name))
					out.push({
						path: prefix + h.name,
						name: h.name,
						handle: h,
						dir
					});
			} else if (SKIP.test(h.name)) continue;
			else if (depth < maxDepth)
				await walk(h, `${prefix}${h.name}/`, depth + 1);
			else deeper?.push(prefix + h.name);
		}
		if (empty && prefix) emptyDirs?.push(prefix.slice(0, -1));
	};
	await walk(root, '', 0);
	return out.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Lists every file in the folder, as a file manager lists them: data, code and text open, the rest
 * (isBinaryFile) shows in the list only. A file made elsewhere (`app.js`) doesn't vanish from it.
 */
export const listFiles = (root: FileSystemDirectoryHandle, limits?: Limits) =>
	walkFiles(root, () => true, limits);

/** Lists the folder's `name.theme.css` files: themes of the reader's own. */
export const listThemeFiles = (root: FileSystemDirectoryHandle) =>
	walkFiles(root, isThemeFile, { maxFiles: 100 });

/** Lists the folder's `xx.ui.json` files: the UI in languages of the reader's own. */
export const listCatalogFiles = (root: FileSystemDirectoryHandle) =>
	walkFiles(root, (n) => catalogLanguage(n) !== undefined, { maxFiles: 50 });

async function fileIn(
	dir: FileSystemDirectoryHandle,
	name: string
): Promise<FileSystemFileHandle | undefined> {
	try {
		return await dir.getFileHandle(name);
	} catch {
		return undefined;
	}
}

export const readText = async (h: FileSystemFileHandle) =>
	(await h.getFile()).text();

/**
 * Reads a folder through its handle. A path out of it (`../defs.json`) isn't found: a folder can't
 * reach its parent.
 */
function reader(dir: FileSystemDirectoryHandle): FolderReader {
	return {
		read: async (path) => {
			const h = await fileAt(dir, path);
			return h && readText(h);
		},
		names: async () => {
			const out: string[] = [];
			for await (const h of dir.values())
				if (h.kind === 'file') out.push(h.name);
			return out;
		}
	};
}

/** Reads what lies beside a data file: its hints, CSS, schema and labels. */
export async function readSidecars(
	dir: FileSystemDirectoryHandle,
	dataName: string,
	/** Holds the data's text, for a `$schema` it names. */
	dataText = ''
): Promise<Beside> {
	return readBeside(reader(dir), dataName, dataText);
}

/** Reads the `labels.json` files from a data file's folder up to the opened one `root`, nearest first. */
export const readFolderLabels = (
	root: FileSystemDirectoryHandle,
	dataPath: string
) => readFolderLabelsIn(reader(root), dataPath);

/** Gets a file by a `/`-separated path below `dir`. */
export async function fileAt(
	dir: FileSystemDirectoryHandle,
	path: string
): Promise<FileSystemFileHandle | undefined> {
	const parts = path.split('/');
	let at = dir;
	try {
		for (const p of parts.slice(0, -1)) at = await at.getDirectoryHandle(p);
	} catch {
		return undefined;
	}
	return fileIn(at, parts.at(-1)!);
}

/**
 * Gets a folder by a `/`-separated path below `root`, '' for `root` itself. Throws when one on the
 * way is gone (renamed or deleted since it was listed).
 */
export async function dirAt(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<FileSystemDirectoryHandle> {
	let at = root;
	for (const p of path ? path.split('/') : [])
		at = await at.getDirectoryHandle(p);
	return at;
}

/** Lists a folder below `root` by its path ('' for `root`), for core's inFolder; undefined for none. */
export const namesIn =
	(root: FileSystemDirectoryHandle) =>
	async (path: string): Promise<string[] | undefined> => {
		try {
			const names: string[] = [];
			for await (const n of (await dirAt(root, path)).keys()) names.push(n);
			return names;
		} catch {
			return undefined;
		}
	};

/** Tells what a file or folder can't be called: empty, `.` or `..`, or with a character Windows refuses. */
export const badName = (name: string) =>
	!name.trim() || name === '.' || name === '..' || /[/\\:*?"<>|]/.test(name);

/** Whether `dir` holds something called `name`, as a file system that ignores case would see it. */
export async function holdsName(dir: FileSystemDirectoryHandle, name: string) {
	for await (const n of dir.keys())
		if (n.toLowerCase() === name.toLowerCase()) return true;
	return false;
}

/**
 * Finds a data file's own files beside it, its hints, CSS, schema and labels, each with the name it
 * takes for the data file called `to`. None when another data file shares its stem
 * (`orders.json` and `orders.csv`): their files are both of theirs.
 */
export async function companions(
	dir: FileSystemDirectoryHandle,
	dataName: string,
	to = dataName
): Promise<[from: string, to: string][]> {
	const was = sidecarNames(dataName);
	const next = sidecarNames(to);
	const out: [string, string][] = [];
	for await (const name of dir.keys()) {
		if (
			name !== dataName
			&& isDataFile(name)
			&& dataStem(name) === dataStem(dataName)
		)
			return [];
		const lang = labelsLanguage(dataName, name);
		if (name === was.hints) out.push([name, next.hints]);
		else if (name === was.css) out.push([name, next.css]);
		else if (name === was.schema) out.push([name, next.schema]);
		else if (name === was.ownLabels) out.push([name, next.ownLabels]);
		else if (lang) out.push([name, next.labels(lang)]);
	}
	return out;
}

async function copyFile(
	from: FileSystemFileHandle,
	dir: FileSystemDirectoryHandle,
	name: string
) {
	const h = await dir.getFileHandle(name, { create: true });
	// As the File itself, not its bytes: the page doesn't hold a film's gigabytes to copy it.
	await writeFile(h, await from.getFile());
	return h;
}

/** Copies a file within its folder under another name. */
export const duplicateIn = async (
	dir: FileSystemDirectoryHandle,
	from: string,
	to: string
) => copyFile(await dir.getFileHandle(from), dir, to);

async function copyDir(
	from: FileSystemDirectoryHandle,
	into: FileSystemDirectoryHandle,
	name: string
) {
	const to = await into.getDirectoryHandle(name, { create: true });
	for await (const h of from.values())
		if (h.kind === 'file') await copyFile(h, to, h.name);
		else await copyDir(h, to, h.name);
}

/**
 * Renames a file or folder in `dir`. Where the browser can't move it (older Chromium, for
 * folders on disk), it's copied under the new name and the old one deleted.
 */
export async function renameIn(
	dir: FileSystemDirectoryHandle,
	from: string,
	to: string
) {
	const h = await dir
		.getFileHandle(from)
		.catch(() => dir.getDirectoryHandle(from));
	try {
		if (!h.move) throw new Error('no move');
		await h.move(to);
		return;
	} catch {
		// Copied below.
	}
	// On a disk that ignores case, a copy to `Orders.json` would land on `orders.json` itself.
	if (from !== to && from.toLowerCase() === to.toLowerCase()) {
		const step = `${to}.renaming`;
		await renameIn(dir, from, step);
		return renameIn(dir, step, to);
	}
	if (h.kind === 'file') await copyFile(h, dir, to);
	else await copyDir(h, dir, to);
	await dir.removeEntry(from, { recursive: true });
}

/** Strips a name to its stem for a copy; a bare trailing dot goes too, so `notes.` copies to `notes copy.`. */
const copiedStem = (name: string) =>
	name.endsWith('.') ? name.slice(0, -1) : fileStem(name);

/** Picks a free name for a copy: `orders.json` → `orders copy.json`, then `orders copy 2.json`, … whichever is free in `dir`. */
export async function copyName(dir: FileSystemDirectoryHandle, name: string) {
	const stem = isDataFile(name) ? dataStem(name) : copiedStem(name);
	const ext = name.slice(stem.length);
	for (let n = 1; ; n++) {
		const candidate = `${stem} copy${n > 1 ? ` ${n}` : ''}${ext}`;
		if (!(await holdsName(dir, candidate))) return candidate;
	}
}

export async function writeFile(
	h: FileSystemFileHandle,
	data: string | Uint8Array<ArrayBuffer> | Blob
) {
	const w = await h.createWritable();
	await w.write(data);
	await w.close();
}

/**
 * Writes beside a data file, creating the file on first write. Empty text writes nothing when
 * the file doesn't exist yet: clearing the Hints tab of a file that never had any leaves no
 * empty file behind.
 */
export async function writeSidecar(
	dir: FileSystemDirectoryHandle,
	name: string,
	text: string
) {
	const existing = await fileIn(dir, name);
	if (!existing && !text.trim()) return;
	await writeFile(
		existing ?? (await dir.getFileHandle(name, { create: true })),
		text
	);
}
