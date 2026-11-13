/**
 * Proves a formatting change didn't change what renders: compiles every .svelte file as it is in
 * git (default HEAD) and as it is on disk, and lists the files whose compiled output differs.
 * Svelte turns template whitespace into the text nodes it renders, so a reformat that adds or
 * drops a space between inline elements shows up here, while pure re-indentation doesn't.
 *
 *   node scripts/check-render-unchanged.ts [ref]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';

const ref = process.argv[2] ?? 'HEAD';
/** Compiled before/after pairs of the files that differ, for a closer look. */
const out = join(import.meta.dirname, '..', '.scratch', 'render-check');
mkdirSync(out, { recursive: true });
const git = (...args: string[]) =>
	execFileSync('git', args, { encoding: 'utf8' });
const files = git('ls-files', '*.svelte').split('\n').filter(Boolean);

// Whitespace runs collapse to one space: a newline and indent inside a text node renders like a
// space (outside <pre> and pre-wrap text), while a space appearing or vanishing still shows.
const build = (filename: string, source: string) =>
	compile(source, {
		filename,
		generate: 'client',
		dev: false,
		runes: true
	}).js.code;
const collapse = (code: string) => code.replace(/\s+/g, ' ');

let changed = 0;
for (const f of files) {
	let before: string;
	try {
		before = git('show', `${ref}:${f}`);
	} catch {
		continue; // new since ref
	}
	const a = build(f, before);
	const b = build(f, readFileSync(f, 'utf8'));
	if (collapse(a) === collapse(b)) continue;
	changed++;
	const base = join(out, f.replace(/[\\/]/g, '__'));
	writeFileSync(`${base}.before.js`, a);
	writeFileSync(`${base}.after.js`, b);
	console.log(`${f} renders differently:`);
	try {
		git(
			'diff',
			'--no-index',
			'-U0',
			'--no-color',
			`${base}.before.js`,
			`${base}.after.js`
		);
	} catch (e) {
		// git diff exits 1 when the files differ; its output is the point.
		const lines = String((e as { stdout?: string }).stdout ?? '').split('\n');
		console.log(lines.filter((l) => /^[-+](?![-+])/.test(l)).join('\n'));
	}
}
console.log(
	changed
		? `${changed} file(s) differ`
		: `all ${files.length} files render the same`
);
