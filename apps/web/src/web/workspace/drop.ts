// Takes in files and folders dropped on the page. Chromium hands them over as handles, which open as
// Open files… and Open folder do (remembered, saved back to); other browsers only let the page
// read them, a folder through the older entries API.
import {
	isDataFile,
	isHintsFile,
	isLabelsFile
} from '@arbitrary-ui/core/input/sidecar';
import { GIT_DIR, ignored, readIgnore, type IgnoreFile } from './gitignore.ts';
import type { Current, Workspace } from './workspace.svelte';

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
	/** Holds files the page only reads (the browser can't keep them), and the folders they came from. */
	| { once: File[]; folders: string[] };

/**
 * Remembers what was dropped as handles: each folder as Open folder does, the files as Open
 * files… does. Opens the one file dropped, compares several, else opens the first folder's first
 * file. A file the app can't keep (no data file) makes the whole drop read once, as before.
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
	if (!dirs.length && files.some((f) => !isDataFile(f.name)))
		return { once: drop.files, folders: [] };
	const folders = [];
	for (const d of dirs) folders.push(await ws.addFolder(d));
	const picked = await ws.addFiles(files);
	if (picked.length > 1) return { compare: picked };
	if (picked[0]) return { open: picked[0] };
	const first = folders.find((o) => o?.files?.length);
	return first && { open: { id: first.entry.id, path: first.files![0].path } };
}

/**
 * Names a folder skipped without asking its `.gitignore`: a dropped folder is read once, whole and
 * into memory, so one no `.gitignore` names (a checkout without one) must not fill the file cap.
 * An opened folder lists it unless its `.gitignore` names it.
 */
const SKIP = /^node_modules$/;
const MAX_FILES = 200;
const MAX_DEPTH = 4;

/** Tells whether a name is something a dropped folder holds that opens with its data: data files, their hints and labels. */
const opens = (name: string) =>
	isDataFile(name) || isHintsFile(name) || isLabelsFile(name);

/**
 * Reads the files the dropped entries hold, once: a file as it is, a folder's that open (to a
 * depth and a number, as a folder opened by mistake mustn't walk the disk), named by their path
 * in it so two folders' `data.json` stay apart.
 */
export async function readEntries(
	entries: FileSystemEntry[]
): Promise<{ once: File[]; folders: string[] }> {
	const once: File[] = [];
	const folders: string[] = [];
	// `depth` 0 is what was dropped, taken whatever it is; inside a folder, what opens. `at` is the
	// path below the dropped folder ('' for it), which its `.gitignore` files (`rules`) are read against.
	const walk = async (
		e: FileSystemEntry,
		prefix: string,
		depth: number,
		at: string,
		rules: readonly IgnoreFile[]
	) => {
		if (once.length >= MAX_FILES) return;
		if (e.isFile) {
			if (depth && (!opens(e.name) || ignored(rules, at, false))) return;
			const f = await fileOf(e as FileSystemFileEntry);
			once.push(
				prefix
					? new File([f], prefix + f.name, {
							type: f.type,
							lastModified: f.lastModified
						})
					: f
			);
		} else if (
			depth <= MAX_DEPTH
			&& !(
				depth
				&& (SKIP.test(e.name) || e.name === GIT_DIR || ignored(rules, at, true))
			)
		) {
			const children = await childrenOf(e as FileSystemDirectoryEntry);
			const own = children.find((c) => c.isFile && c.name === '.gitignore');
			const here = own
				? [
						...rules,
						readIgnore(
							at,
							await (await fileOf(own as FileSystemFileEntry)).text()
						)
					]
				: rules;
			for (const c of children)
				await walk(
					c,
					depth ? `${prefix}${e.name}/` : '',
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
