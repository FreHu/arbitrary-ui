// The docs name files that exist. A doc that sends a reader or an agent to a file gone since sends
// them looking for it, then to guess what replaced it: a rename or a removal fixes the docs too.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

/**
 * Lists every file git tracks or would, by its path from the repository's root: a new one not yet added
 * counts, build outputs (ignored) don't.
 */
const tracked = execFileSync(
	'git',
	['ls-files', '--cached', '--others', '--exclude-standard'],
	{ cwd: root, encoding: 'utf8' }
)
	.split('\n')
	.filter(Boolean);
const trackedSet = new Set(tracked);
const folders = new Set(
	tracked.flatMap((f) =>
		f
			.split('/')
			.slice(0, -1)
			.map((_, i, parts) => parts.slice(0, i + 1).join('/'))
	)
);

/** Selects the docs: every AGENTS.md and README.md, and docs/. Test fixtures name files on purpose. */
const docs = tracked.filter(
	(f) =>
		/(^|\/)(AGENTS|README)\.md$|^docs\/.*\.md$/.test(f)
		&& !f.includes('/fixtures/')
);

/** Lists what is named but not in the repository, on purpose: what a build writes. */
const BUILT: Record<string, string> = {
	'cli.mjs': 'npm run build:cli writes apps/cli/build/cli.mjs',
	'arbitrary-ui.js':
		'npm run build:element writes apps/element/build/arbitrary-ui.js'
};

/**
 * Matches source files, which a name in backticks points to. Example names don't: data (`orders.json`),
 * and a file's own stylesheet or theme (`orders.css`), so a bare stylesheet is checked only as a path.
 */
const CODE = /\.(?:svelte|ts|js|mjs|cjs)$/;
const STYLESHEET_PATH = /\/[^/]+\.css$/;
/** Matches what is not a file's name: an extension alone, a path cut short with `…`, a pattern, a package, an alias. */
const NOT_A_NAME = /^\.[a-z]+$|…|[*{}<>]|^[@~#]|^\.scratch\//;
/** Matches where a build writes: gitignored. */
const BUILD_OUTPUT = /(?:^|\/)build\//;

const exists = (p: string) => trackedSet.has(p) || folders.has(p);

/** Gives a path from the root, with `..` and `.` resolved; outside the repository, undefined. */
function fromRoot(dir: string, name: string): string | undefined {
	const p = path.posix.normalize(path.posix.join(dir, name));
	return p.startsWith('../') ? undefined : p.replace(/\/$/, '');
}

/** Tells whether a source file named in prose exists where it may be: beside the doc, under its src/, or any path ending so. */
function anywhere(dir: string, name: string): boolean {
	const bare = name.replace(/^\.\//, '');
	for (const base of [dir, `${dir}/src`, '', 'packages', 'apps'])
		if (exists(path.posix.join(base, bare))) return true;
	return tracked.some((f) => f === bare || f.endsWith(`/${bare}`));
}

function missingIn(doc: string): string[] {
	const text = readFileSync(path.join(root, doc), 'utf8');
	const dir = path.posix.dirname(doc) === '.' ? '' : path.posix.dirname(doc);
	const missing: string[] = [];
	// Links resolve from the doc, as GitHub and an editor follow them. One that leaves the repository
	// counts as missing: a fresh clone has nothing there, whatever sits beside this checkout.
	for (const [, target] of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
		if (/^[a-z]+:/i.test(target)) continue;
		const p = fromRoot(dir, decodeURIComponent(target));
		if (p === undefined || !exists(p)) missing.push(target);
	}
	for (const [, name] of text.matchAll(/`([^`\s]+)`/g)) {
		if (!CODE.test(name) && !STYLESHEET_PATH.test(name)) continue;
		if (NOT_A_NAME.test(name) || BUILD_OUTPUT.test(name) || name in BUILT)
			continue;
		if (!anywhere(dir, name)) missing.push(name);
	}
	return [...new Set(missing)];
}

describe('the docs', () => {
	it('name only files that exist', () => {
		const stale = Object.fromEntries(
			docs.map((d) => [d, missingIn(d)]).filter(([, m]) => m.length)
		);
		expect(stale).toEqual({});
	});
});
