// Gives access to a folder on disk, through the browser's File System Access handles: its data files, and
// reading and writing the text beside them.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { bytesOf, textOfBlob } from '@arbitrary-ui/core/input/text-in';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import { baseName, fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	catalogLanguage,
	dataStem,
	isDataFile,
	isThemeFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	readBeside,
	readFolderAui as readFolderAuiIn,
	type Beside as ReadBeside,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import { GIT_DIR, ignored, readIgnore, type IgnoreFile } from './gitignore.ts';

export interface FolderFile {
	/** Holds the path from the folder, segments joined with `/`: `exports/orders.json`. */
	path: string;
	name: string;
	handle: FileSystemFileHandle;
	/** Holds the folder it sits in, where its options and CSS go. */
	dir: FileSystemDirectoryHandle;
}

/**
 * Holds what one folder holds itself, by paths from the opened folder: every file, as a file manager
 * lists them (data, code and text open, the rest shows in the list only), sorted by path, and its
 * subfolders.
 */
export interface Level {
	files: FolderFile[];
	dirs: string[];
}

/** Reads what the folder `dir`, at `path` in the opened folder, holds itself, its subfolders' handles too. */
async function readLevel(dir: FileSystemDirectoryHandle, path: string) {
	const prefix = path ? `${path}/` : '';
	const files: FolderFile[] = [];
	const subfolders: [string, FileSystemDirectoryHandle][] = [];
	for await (const h of dir.values())
		if (h.kind === 'file')
			files.push({
				path: prefix + h.name,
				name: h.name,
				handle: h,
				dir
			});
		else subfolders.push([prefix + h.name, h]);
	files.sort((a, b) => a.path.localeCompare(b.path));
	return { files, subfolders };
}

/** Lists what the folder `dir`, at `path` in the opened folder ('' for that one), holds itself. */
export async function listLevel(
	dir: FileSystemDirectoryHandle,
	path: string
): Promise<Level> {
	const { files, subfolders } = await readLevel(dir, path);
	return { files, dirs: subfolders.map(([p]) => p) };
}

/** Lists the opened folder's own `name.theme.css` files: themes of the reader's own. */
export const themeFilesIn = (level: Level) =>
	level.files.filter((f) => isThemeFile(f.name));

/** Lists the opened folder's own `xx.ui.json` files: the UI in languages of the reader's own. */
export const catalogFilesIn = (level: Level) =>
	level.files.filter((f) => catalogLanguage(f.name) !== undefined);

/** Describes a walk below a folder: who hears what it lists, and what it collects. */
export interface Walk {
	/** Hears each folder's level as it's listed, everything in it, what `.gitignore` leaves out too. */
	level(path: string, level: Level): void;
	/** Collects the paths of the files and folders left out: `.git`, and what `.gitignore` files name. */
	skipped: string[];
	/** Collects the subfolders that couldn't be listed (a junction Windows refuses), with why. */
	unlisted: SkippedFile[];
	/** Tells the walk to stop: what it lists is no longer wanted. */
	stopped(): boolean;
}

/** Reads the `.gitignore` files in `root` and each folder down to the one holding `path`, nearest last. */
async function ignoreFilesAbove(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<IgnoreFile[]> {
	const out: IgnoreFile[] = [];
	const parts = path ? path.split('/') : [];
	for (let i = 0; i < parts.length; i++) {
		const at = parts.slice(0, i).join('/');
		const h = await fileAt(root, at ? `${at}/.gitignore` : '.gitignore');
		if (h) out.push(readIgnore(at, await readText(h)));
	}
	return out;
}

/**
 * Finds what in the folder at `path` (its `level`) `.git` or a `.gitignore` leaves out, by path: those
 * of the folders above it and its own, as a walk would skip them. A file or folder inside one left out
 * is too: git never looks in.
 */
export async function ignoredIn(
	root: FileSystemDirectoryHandle,
	path: string,
	level: Level
): Promise<Set<string>> {
	const out = new Set<string>();
	const parts = path ? path.split('/') : [];
	// Inside `.git`, or a folder named left out, everything is.
	for (let i = 1; i <= parts.length; i++) {
		const at = parts.slice(0, i).join('/');
		const above = await ignoreFilesAbove(root, at);
		if (parts[i - 1] === GIT_DIR || ignored(above, at, true)) {
			for (const f of level.files) out.add(f.path);
			for (const d of level.dirs) out.add(d);
			return out;
		}
	}
	const rules = await ignoreFilesAbove(root, path ? `${path}/x` : 'x');
	for (const f of level.files)
		if (ignored(rules, f.path, false)) out.add(f.path);
	for (const d of level.dirs)
		if (baseName(d) === GIT_DIR || ignored(rules, d, true)) out.add(d);
	return out;
}

/**
 * Lists every folder below `path` in the opened folder `root`, `path` included, as `w` asks: a
 * folder at a time, each level whole, but walks into no folder `.git` or a `.gitignore` leaves out.
 * A folder that is itself left out (`node_modules`), walked anyway, follows only its own files' rules.
 */
export async function walkBelow(
	root: FileSystemDirectoryHandle,
	path: string,
	w: Walk
) {
	const start = await dirAt(root, path);
	const above = await ignoreFilesAbove(root, path);
	await walkIn(start, path, path && ignored(above, path, true) ? [] : above, w);
}

async function walkIn(
	dir: FileSystemDirectoryHandle,
	path: string,
	rules: readonly IgnoreFile[],
	w: Walk
) {
	if (w.stopped()) return;
	const { files, subfolders } = await readLevel(dir, path);
	const own = files.find((f) => f.name === '.gitignore');
	const here = own
		? [...rules, readIgnore(path, await readText(own.handle))]
		: rules;
	w.level(path, { files, dirs: subfolders.map(([p]) => p) });
	for (const f of files)
		if (ignored(here, f.path, false)) w.skipped.push(f.path);
	for (const [p, h] of subfolders) {
		if (h.name === GIT_DIR || ignored(here, p, true)) {
			w.skipped.push(p);
			continue;
		}
		try {
			await walkIn(h, p, here, w);
		} catch (e) {
			// One subfolder refused costs only itself.
			w.unlisted.push({ name: p, error: messageOf(e) });
		}
	}
}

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

/** Tells whether a file or folder isn't there any more: a drive taken away, a move, a delete. */
export const isGone = (e: unknown) =>
	e instanceof DOMException && e.name === 'NotFoundError';

/** Reads a file's text, in the encoding it is in. */
export const readText = async (h: FileSystemFileHandle) =>
	textOfBlob(await h.getFile());

/**
 * Builds a file's version: when it was last modified, and its size. The size too, as an append doesn't
 * always move the time: the browser's own file system keeps it, FAT counts in 2 s steps.
 */
export const versionOf = (f: File) => `${f.lastModified} ${f.size}`;

/** Remembers a file looked for on disk, to tell whether it changed, appeared or went since. */
export interface Seen {
	find(): Promise<FileSystemFileHandle | undefined>;
	/** Holds the version it was read at; undefined where there was none. */
	version: string | undefined;
}

/** Tells whether a file was written, made or deleted since it was read. */
export async function changedSince(s: Seen): Promise<boolean> {
	const h = await s.find();
	const now = await h?.getFile().then(versionOf, () => undefined);
	return now !== s.version;
}

/** Tells whether any of `seen` changed since it was read. */
export async function anyChanged(seen: readonly Seen[]): Promise<boolean> {
	for (const s of seen) if (await changedSince(s)) return true;
	return false;
}

/** Reads the bytes of the file `s` finds, and remembers its version; undefined where there is none. */
export async function readSeen(s: Seen): Promise<Uint8Array | undefined> {
	s.version = undefined;
	const f = await (await s.find())?.getFile();
	// Before its bytes: one that can't be read is tried again once it changes.
	s.version = f && versionOf(f);
	return f && bytesOf(f);
}

/** Reads as readSeen does, one deleted since it was found as none; an error names the file. */
export async function readSeenOrNone(s: Seen): Promise<Uint8Array | undefined> {
	try {
		return await readSeen(s);
	} catch (e) {
		if (!isGone(e))
			throw new Error(`${(await s.find())?.name}: ${messageOf(e)}`, {
				cause: e
			});
		s.version = undefined;
		return undefined;
	}
}

/**
 * Reads a folder through its handle. A path out of it (`../defs.json`) isn't found: a folder can't
 * reach its parent. `seen` collects each file looked for, found or not.
 */
export function reader(
	dir: FileSystemDirectoryHandle,
	seen: Seen[] = []
): FolderReader {
	return {
		read: (path) => {
			const s: Seen = { find: () => fileAt(dir, path), version: undefined };
			seen.push(s);
			return readSeenOrNone(s);
		}
	};
}

/** Reads what lies beside a data file: its aui file, CSS and schema. */
export async function readSidecars(
	dir: FileSystemDirectoryHandle,
	dataName: string,
	/** Holds the data's text, for a `$schema` it names. */
	dataText = '',
	seen?: Seen[]
): Promise<ReadBeside> {
	return readBeside(reader(dir, seen), dataName, dataText);
}

/** Reads the `aui.json` in the folder of each data file, by path from the opened folder `root`. */
export const readFolderAui = (
	root: FileSystemDirectoryHandle,
	dataPaths: string | readonly string[],
	seen?: Seen[]
) => readFolderAuiIn(reader(root, seen), dataPaths);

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
 * Finds a data file's own files beside it, its aui file, CSS and schema, each with the name it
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
		if (name === was.aui) out.push([name, next.aui]);
		else if (name === was.css) out.push([name, next.css]);
		else if (name === was.schema) out.push([name, next.schema]);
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

/**
 * Tells whether the browser refused `e` because of where the file is. Chrome refuses writes under
 * its list of guarded folders with a SecurityError, even after the reader granted write access.
 */
const isWriteBlocked = (e: unknown) =>
	e instanceof DOMException && e.name === 'SecurityError';

export async function writeFile(
	h: FileSystemFileHandle,
	data: string | Uint8Array<ArrayBuffer> | Blob
) {
	const w = await h.createWritable().catch((e: unknown) => {
		if (isWriteBlocked(e))
			throw new Error(t('files.writeBlocked', { name: h.name }), { cause: e });
		throw e;
	});
	await w.write(data);
	await w.close();
}

/**
 * Tells whether the browser would refuse to write `h` because of where it is, without changing it:
 * opens a writer and discards it. Needs write access granted; any other failure counts as allowed,
 * left for the save to report.
 */
export async function writeBlocked(h: FileSystemFileHandle) {
	try {
		await (await h.createWritable()).abort();
		return false;
	} catch (e) {
		return isWriteBlocked(e);
	}
}

/** Names a file beside the data: a file picked, or one in the data's folder, where it may not be yet. */
export type Beside =
	| FileSystemFileHandle
	| { dir: FileSystemDirectoryHandle; name: string };

const handleOf = async (at: Beside) =>
	'dir' in at ? fileIn(at.dir, at.name) : at;

/** Reads a file beside the data as it is now; undefined where there is none, or none any more. */
export const readNow = async (at: Beside) => {
	const h = await handleOf(at);
	return (
		h
		&& readText(h).catch((e: unknown) => {
			if (isGone(e)) return undefined;
			throw e;
		})
	);
};

/**
 * Writes a file beside the data, as every write there does: reads it again and writes what `change` makes
 * of it, so what another program wrote there meanwhile is `change`'s to keep. Undefined leaves the file.
 * Empty text makes no file where there is none: clearing a tab that never had one leaves none behind.
 */
export async function rewrite(
	at: Beside,
	change: (now: string | undefined) => string | undefined
) {
	const was = await readNow(at);
	const written = change(was);
	if (
		written !== undefined
		&& written !== was
		&& (was !== undefined || written.trim())
	)
		await writeFile(
			'dir' in at ? await at.dir.getFileHandle(at.name, { create: true }) : at,
			written
		);
	return { was, written };
}
