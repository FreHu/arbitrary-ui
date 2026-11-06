// A folder's files as the sidebar shows them: nested by subfolder, or found by a search.
import { isSoundName } from '@arbitrary-ui/core/infer/audio';
import { isLrcName } from '@arbitrary-ui/core/infer/lrc';

/** A subfolder: its own subfolders first, then its files, each by name. */
export interface DirNode<F> {
	name: string;
	/** From the opened folder, `/`-joined; '' for the folder itself. */
	path: string;
	dirs: DirNode<F>[];
	files: F[];
}

/** The tree of `files`, with `emptyDirs` (paths of subfolders holding nothing) shown too. */
export function fileTree<F extends { path: string }>(
	files: F[],
	emptyDirs: string[] = []
): DirNode<F> {
	const root: DirNode<F> = { name: '', path: '', dirs: [], files: [] };
	const dirOf = (parts: string[]) => {
		let at = root;
		for (const part of parts) {
			const path = at.path ? `${at.path}/${part}` : part;
			let next = at.dirs.find((d) => d.name === part);
			if (!next) {
				next = { name: part, path, dirs: [], files: [] };
				at.dirs.push(next);
			}
			at = next;
		}
		return at;
	};
	for (const f of files) dirOf(f.path.split('/').slice(0, -1)).files.push(f);
	for (const d of emptyDirs) dirOf(d.split('/'));
	const sort = (d: DirNode<F>) => {
		d.dirs.sort((a, b) => a.name.localeCompare(b.name));
		d.files.sort((a, b) => a.path.localeCompare(b.path));
		d.dirs.forEach(sort);
	};
	sort(root);
	return root;
}

/** The songs right in `dir` ('' for the folder itself) and their `.lrc` files; none for fewer than two songs. */
export function songFiles<F extends { path: string }>(
	files: F[],
	dir: string
): F[] {
	const inDir = files.filter(
		(f) =>
			f.path.slice(0, f.path.lastIndexOf('/') + 1) === (dir ? `${dir}/` : '')
	);
	const songs = inDir.filter((f) => isSoundName(f.path));
	return songs.length < 2
		? []
		: [...songs, ...inDir.filter((f) => isLrcName(f.path))];
}

/** Whether `dir` holds the file at `path`, at any depth. */
export const holds = (dir: string, path: string | undefined) =>
	!!path && (dir === '' || path.startsWith(`${dir}/`));

/** Files whose path has every word of the query, in any case and order: `exp cust` finds `exports/customers.json`. */
export function searchFiles<F extends { path: string }>(
	files: F[],
	query: string
): F[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return files;
	return files.filter((f) => {
		const p = f.path.toLowerCase();
		return words.every((w) => p.includes(w));
	});
}
