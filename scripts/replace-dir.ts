// Moves a freshly built folder's files over another, which a running dev server serves, so that one is
// never empty or half-written: each file goes in whole (written beside, then renamed over), the chunks
// and assets before the entry that imports them (swapOrder), and only then do the files the new build
// lacks go. A page loaded meanwhile gets the old entry with its chunks, or the new one with all of its.
// Usage: node scripts/replace-dir.ts <built folder> <served folder>; the built folder goes when done.
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	renameSync,
	rmSync
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { swapOrder } from './lib/swap-order.ts';

const [from, to] = process.argv.slice(2);
if (!from || !to) {
	console.error(
		'usage: node scripts/replace-dir.ts <built folder> <served folder>'
	);
	process.exit(1);
}

/** Lists a folder's files, by their paths from it. */
const filesIn = (dir: string): string[] =>
	existsSync(dir)
		? readdirSync(dir, { recursive: true, withFileTypes: true })
				.filter((e) => e.isFile())
				.map((e) => relative(dir, join(e.parentPath, e.name)))
		: [];

const built = swapOrder(filesIn(from));
for (const file of built) {
	const target = join(to, file);
	mkdirSync(dirname(target), { recursive: true });
	// Beside it first: a reader never meets a file half copied.
	const next = `${target}.next`;
	copyFileSync(join(from, file), next);
	renameSync(next, target);
}
const kept = new Set(built);
for (const file of filesIn(to))
	if (!kept.has(file)) rmSync(join(to, file), { force: true });
rmSync(from, { recursive: true, force: true });
console.log(`replaced ${to} with ${built.length} files`);
