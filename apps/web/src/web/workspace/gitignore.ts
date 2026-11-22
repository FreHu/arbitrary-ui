// Tells which files and folders a folder's `.gitignore` files leave out, as git reads them: each file's
// patterns apply below its own folder, and the nearest file whose patterns name a path decides it.
import ignore, { type Ignore } from 'ignore';

/** Names git's own store, walked by no tree: no `.gitignore` names it. */
export const GIT_DIR = '.git';

/** Holds one `.gitignore`: the folder it sits in (its path in the opened folder, '' for that one) and its patterns. */
export interface IgnoreFile {
	at: string;
	rules: Ignore;
}

/** Reads the text of the `.gitignore` in the folder `at`. */
export const readIgnore = (at: string, text: string): IgnoreFile => ({
	at,
	rules: ignore().add(text)
});

/**
 * Tells whether `files` (nearest last) leave out the file or folder (`dir`) at `path`. A pattern
 * that names it and one that brings it back (`!keep.log`) in the same file: the later wins.
 */
export function ignored(
	files: readonly IgnoreFile[],
	path: string,
	dir: boolean
): boolean {
	for (let i = files.length - 1; i >= 0; i--) {
		const { at, rules } = files[i];
		const rel = at ? path.slice(at.length + 1) : path;
		const r = rules.test(dir ? `${rel}/` : rel);
		if (r.ignored) return true;
		if (r.unignored) return false;
	}
	return false;
}
