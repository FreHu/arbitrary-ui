// Keeps what is known of an opened folder listed a folder at a time: the files and subfolders of
// each folder listed so far, and the trees walked below some of them. Each change builds a new
// listing, as the workspace keeps them raw.
import { folderOf, isInFolder } from '@arbitrary-ui/core/input/folder-path';
import type { FolderFile, Level } from './folder.ts';

/**
 * Holds every file below a folder, listed for its tree but what `.gitignore` leaves out: still being
 * walked, or done.
 */
export interface Tree {
	done: boolean;
	/** Counts the files the walk has listed so far. */
	seen: number;
	/** Lists what the walk left out, by path: `.git`, what `.gitignore` files name. */
	skipped: string[];
}

/** Holds what is listed of a folder so far. */
export interface Listing {
	/** Lists the files of the folders listed so far: its own first. */
	files?: FolderFile[];
	/** Lists the subfolders of the folders listed so far, by path. */
	dirs?: string[];
	/** Lists the folders whose own files and subfolders are listed, by path, '' for itself. */
	levels?: string[];
	/** Holds the trees listed below its folders, by the folder's path. */
	trees?: Record<string, Tree>;
}

/** Tells whether `path` is the folder `dir` or inside it, '' holding everything. */
export const atOrIn = (dir: string, path: string) =>
	path === dir || isInFolder(dir, path);

/**
 * Finds the tree that lists every file below `dir` of `o`: its own, or one of a folder it's in that
 * didn't leave it out.
 */
export function treeOf(
	o: Listing | undefined,
	dir: string
): { at: string; tree: Tree } | undefined {
	for (const [at, tree] of Object.entries(o?.trees ?? {}))
		if (atOrIn(at, dir) && !tree.skipped.some((s) => atOrIn(s, dir)))
			return { at, tree };
	return undefined;
}

/**
 * Puts `levels`, each a folder's own files and subfolders, into `o` in place of what was known of
 * those folders: a subfolder gone from one takes what was known below it.
 */
export function withLevels<T extends Listing>(
	o: T,
	levels: readonly [string, Level][]
): T {
	if (!levels.length) return o;
	const paths = new Set(levels.map(([p]) => p));
	const newDirs = new Set(levels.flatMap(([, l]) => l.dirs));
	const gone = (o.dirs ?? []).filter(
		(d) => paths.has(folderOf(d)) && !newDirs.has(d)
	);
	const stale = (p: string) => gone.some((g) => atOrIn(g, p));
	return {
		...o,
		files: [
			...(o.files ?? []).filter(
				(f) => !paths.has(folderOf(f.path)) && !stale(f.path)
			),
			...levels.flatMap(([, l]) => l.files)
		],
		dirs: [
			...(o.dirs ?? []).filter((d) => !paths.has(folderOf(d)) && !stale(d)),
			...newDirs
		],
		levels: [
			...(o.levels ?? []).filter((l) => !paths.has(l) && !stale(l)),
			...paths
		],
		trees: Object.fromEntries(
			Object.entries(o.trees ?? {}).filter(([at]) => !stale(at))
		)
	};
}

/** Takes from `o` what was listed of the folders `levels`: listed again when shown again. */
export function withoutLevels<T extends Listing>(
	o: T,
	levels: ReadonlySet<string>
): T {
	return {
		...o,
		files: (o.files ?? []).filter((f) => !levels.has(folderOf(f.path))),
		dirs: (o.dirs ?? []).filter((d) => !levels.has(folderOf(d))),
		levels: (o.levels ?? []).filter((l) => !levels.has(l)),
		trees: Object.fromEntries(
			Object.entries(o.trees ?? {}).filter(([at]) => !levels.has(at))
		)
	};
}
