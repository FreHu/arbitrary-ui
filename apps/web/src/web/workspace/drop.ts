// Takes in files and folders dropped on the page. Chromium hands them over as handles, which open as
// Open files… and Open folder do (remembered, saved back to); other browsers only let the page
// read them, a folder through the older entries API.
import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
import { isDataFile, isAuiFile } from '@arbitrary-ui/core/input/sidecar';
import { GIT_DIR, ignored, readIgnore, type IgnoreFile } from './gitignore.ts';
import { readsOnce, type Current, type Workspace } from './workspace.svelte.ts';

/** Holds what the drop event carried, copied while the event runs because its items can't be read after that. */
export type Drop =
	| {
			kind: 'handles';
			handles: Promise<FileSystemHandle | null>[];
			files: File[];
	  }
	| { kind: 'entries'; entries: FileSystemEntry[]; files: File[] }
	| { kind: 'files'; files: File[] };

/** Holds the drop's data, as an event hands it over or a spec fakes it. */
export interface Dropped {
	items: ArrayLike<DataTransferItem>;
	files: ArrayLike<File>;
}

/**
 * Reads the drop's items, in the drop event itself. `handles`: the page may keep what's dropped
 * (Chromium on a computer), so it's taken as handles. Else a folder among them is taken as
 * entries, to read its files; files alone as they are.
 */
export function takeDrop(data: Dropped, handles: boolean): Drop {
	const items = Array.from(data.items).filter((i) => i.kind === 'file');
	const files = Array.from(data.files);
	if (handles && items.length && items.every((i) => i.getAsFileSystemHandle))
		return {
			kind: 'handles',
			handles: items.map((i) => i.getAsFileSystemHandle!()),
			files
		};
	const entries = items.flatMap((i) => i.webkitGetAsEntry?.() ?? []);
	if (entries.some((e) => e.isDirectory))
		return {
			kind: 'entries',
			entries,
			files
		};
	return { kind: 'files', files };
}

/** Describes what a drop opens. */
export type DropOpens =
	/** Opens one file, a dropped one or a dropped folder's first. */
	| { open: Current }
	/** Compares files dropped together. */
	| { compare: Current[] }
	/** Shows a dropped folder that holds no file to open, in Files. */
	| { folder: string }
	/**
	 * Holds files the page only reads (the browser can't keep them), the folders they came from, and
	 * what the folders' limits left out.
	 */
	| { once: File[]; folders: string[]; cut?: Cut };

/**
 * Says what a dropped folder's limits left out: files past `MAX_FILES`, folders more than
 * `MAX_DEPTH` levels down, or both.
 */
export type Cut = 'files' | 'deep' | 'both';

/**
 * Remembers what was dropped as handles: each folder as Open folder does, the files as Open
 * files… does. Opens the one file dropped, compares several, else opens the first folder's first
 * file. A file the app can't keep (no data file, or one the browser hands no handle for) is read
 * once with those dropped with it, so none is passed over.
 */
export async function openDrop(
	ws: Workspace,
	drop: Drop
): Promise<DropOpens | undefined> {
	if (drop.kind === 'files') return { once: drop.files, folders: [] };
	if (drop.kind === 'entries') return readEntries(drop.entries);
	// An item that isn't a file or folder on disk (text dragged along) has none.
	const handles = (await Promise.allSettled(drop.handles)).flatMap((r) =>
		r.status === 'fulfilled' && r.value ? [r.value] : []
	);
	const dirs = handles.filter(
		(h): h is FileSystemDirectoryHandle => h.kind === 'directory'
	);
	const files = handles.filter(
		(h): h is FileSystemFileHandle => h.kind === 'file'
	);
	if (
		!dirs.length
		&& (files.length < drop.files.length
			|| files.some((f) => !isDataFile(f.name)))
	)
		return { once: drop.files, folders: [] };
	const folders = [];
	for (const d of dirs) folders.push(await ws.addFolder(d));
	// Beside a folder, the drop's own list holds the folder too. One with no handle is in it alone.
	const beside = drop.files.filter((f) => !dirs.some((d) => d.name === f.name));
	if (beside.length > files.length || readsOnce(files))
		return { once: beside, folders: [] };
	const picked = await ws.addFiles(files);
	if (picked.length > 1) return { compare: picked };
	if (picked[0]) return { open: picked[0] };
	const first = folders.find((o) => o?.files?.length);
	if (first)
		return { open: { id: first.entry.id, path: first.files![0].path } };
	return folders[0] && { folder: folders[0].entry.id };
}

/**
 * Names a folder skipped without asking its `.gitignore`: a dropped folder is read once, whole and
 * into memory, so one no `.gitignore` names (a checkout without one) must not fill the file cap.
 * An opened folder lists it unless its `.gitignore` names it.
 */
const SKIP = /^node_modules$/;
/** Holds how many files dropped folders open at most. */
export const MAX_FILES = 200;
/** Holds how many levels of folders below a dropped one are read. */
export const MAX_DEPTH = 4;

/** Tells whether a name is something a dropped folder holds that opens with its data: data files and their aui files. */
const opens = (name: string) => isDataFile(name) || isAuiFile(name);

/**
 * Reads the files the dropped entries hold, once: a file as it is, a folder's that open (to a
 * depth and a number, as a folder opened by mistake mustn't walk the disk), named by their path
 * in it so two folders' `data.json` stay apart, and by the dropped folder too where there are several
 * (`en/` and `cs/`). `cut` says what those limits left out.
 */
export async function readEntries(
	entries: FileSystemEntry[]
): Promise<{ once: File[]; folders: string[]; cut?: Cut }> {
	const once: File[] = [];
	const folders: string[] = [];
	const several = entries.filter((e) => e.isDirectory).length > 1;
	let tooMany = false;
	let tooDeep = false;
	// `depth` 0 is what was dropped, taken whatever it is; inside a folder, what opens. `at` is the
	// path below the dropped folder ('' for it), which its `.gitignore` files (`rules`) are read against.
	const walk = async (
		e: FileSystemEntry,
		prefix: string,
		depth: number,
		at: string,
		rules: readonly IgnoreFile[]
	) => {
		if (e.isFile) {
			if (depth && (!opens(e.name) || ignored(rules, at, false))) return;
			if (once.length >= MAX_FILES) {
				tooMany = true;
				return;
			}
			const f = await fileOf(e as FileSystemFileEntry);
			once.push(
				prefix
					? new File([f], prefix + f.name, {
							type: f.type,
							lastModified: f.lastModified
						})
					: f
			);
		} else if (!(
			depth
			&& (SKIP.test(e.name) || e.name === GIT_DIR || ignored(rules, at, true))
		)) {
			// Past the file cap a folder isn't read, so whether it holds files that open is unknown:
			// it counts as left out, as one too deep does.
			if (once.length >= MAX_FILES) {
				tooMany = true;
				return;
			}
			if (depth > MAX_DEPTH) {
				tooDeep = true;
				return;
			}
			const children = await childrenOf(e as FileSystemDirectoryEntry);
			const own = children.find((c) => c.isFile && c.name === '.gitignore');
			const here = own
				? [
						...rules,
						readIgnore(
							at,
							await textOfBlob(await fileOf(own as FileSystemFileEntry))
						)
					]
				: rules;
			for (const c of children)
				await walk(
					c,
					depth || several ? `${prefix}${e.name}/` : '',
					depth + 1,
					depth ? `${at}${at ? '/' : ''}${c.name}` : c.name,
					here
				);
		}
	};
	for (const e of entries) {
		if (e.isDirectory) folders.push(e.name);
		await walk(e, '', 0, '', []);
	}
	// A folder's, by name, as a folder table orders them.
	if (folders.length) once.sort((a, b) => a.name.localeCompare(b.name));
	if (tooMany && tooDeep) return { once, folders, cut: 'both' };
	if (tooMany) return { once, folders, cut: 'files' };
	if (tooDeep) return { once, folders, cut: 'deep' };
	return { once, folders };
}

const fileOf = (e: FileSystemFileEntry) =>
	new Promise<File>((resolve, reject) => e.file(resolve, reject));

/** Reads a folder's entries: the reader hands them over in batches until one comes back empty. */
async function childrenOf(dir: FileSystemDirectoryEntry) {
	const reader = dir.createReader();
	const all: FileSystemEntry[] = [];
	for (;;) {
		const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
			reader.readEntries(resolve, reject)
		);
		if (!batch.length) return all;
		all.push(...batch);
	}
}
