// Reads and writes CHANGELOG.md at the repository's root, one file for every part of the product.
// Changes since the last release collect under `## [Unreleased]`; a release turns that heading into
// `## [0.2.0] - 2026-12-01`, newest first. The web app's What's new shows the released ones, and
// `scripts/release.ts` cuts a release and reads its notes from here.

/**
 * Lists the usual parts a version's changes go under, as `### ` headings — a loose default, not a
 * strict order. Everywhere is a change to more than one part; the others are the parts that ship.
 * Reorder headings or add custom ones (such as Licensing) wherever it reads best.
 */
export const CHANGELOG_PARTS = [
	'Everywhere',
	'Web app',
	'VS Code',
	'Browser extension',
	'Orca',
	'DeepSeek Harness',
	'Command line',
	'`<arbitrary-ui>` tag',
	'Site'
];

/**
 * Splits markdown into lines, marking lines inside fenced code blocks (` ``` ` or `~~~`, at any
 * indent) — including the opening and closing fence lines — and reporting an unclosed fence.
 */
export function scanMarkdownFences(markdown: string): {
	lines: { line: string; inFence: boolean }[];
	unclosed: boolean;
} {
	let fence: { char: string; len: number } | null = null;
	const lines = markdown.split(/\r?\n/).map((line) => {
		if (fence) {
			if (new RegExp(`^\\s*${fence.char}{${fence.len},}\\s*$`).test(line))
				fence = null;
			return { line, inFence: true };
		}
		const open = /^\s*(`{3,}|~{3,})/.exec(line);
		if (
			open
			&& (open[1][0] === '~' || !line.slice(open[0].length).includes('`'))
		) {
			fence = { char: open[1][0], len: open[1].length };
			return { line, inFence: true };
		}
		return { line, inFence: false };
	});
	return { lines, unclosed: fence !== null };
}

/**
 * Shifts a release's headings down one level (`#### ` → `##### `, `### ` → `#### `) so they sit
 * below the dialog's `h3` version heading, leaving fenced code blocks untouched.
 */
export function shiftReleaseHeadings(markdown: string): string {
	return scanMarkdownFences(markdown)
		.lines.map(({ line, inFence }) =>
			!inFence && /^#{3,4} /.test(line) ? `#${line}` : line
		)
		.join('\n');
}

export interface ChangelogEntry {
	/** Holds the release's version, `0.2.0`. */
	version: string;
	/** Holds the day it was released, `2026-12-01`. */
	date: string;
	/** Holds the markdown under its heading. */
	markdown: string;
}

const VERSION = /^\d+\.\d+\.\d+$/;
const RELEASE =
	/^##[ \t]+\[(\d+\.\d+\.\d+)\][ \t]+-[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*$/;
const UNRELEASED = /^##[ \t]+\[Unreleased\][ \t]*$/;
const HEADING = /^##[ \t]/;

export const isVersion = (v: string) => VERSION.test(v);

/** Splits the text into its `##` sections, each with the line it starts on. */
function sections(lines: string[]) {
	const found: { heading: string; start: number; end: number }[] = [];
	lines.forEach((line, i) => {
		if (!HEADING.test(line)) return;
		if (found.length) found[found.length - 1].end = i;
		found.push({ heading: line, start: i, end: lines.length });
	});
	return found;
}

const body = (lines: string[], s: { start: number; end: number }) =>
	lines
		.slice(s.start + 1, s.end)
		.join('\n')
		.trim();

/** Lists the released entries in the file's order, skipping empty ones and any other heading. */
export function parseChangelog(text: string): ChangelogEntry[] {
	const lines = text.split(/\r?\n/);
	return sections(lines).flatMap((s) => {
		const m = RELEASE.exec(s.heading);
		const markdown = body(lines, s);
		return m && markdown ? [{ version: m[1], date: m[2], markdown }] : [];
	});
}

/** Returns the markdown under `## [Unreleased]`, or undefined when there is no such heading. */
export function unreleased(text: string): string | undefined {
	const lines = text.split(/\r?\n/);
	const s = sections(lines).find((x) => UNRELEASED.test(x.heading));
	return s && body(lines, s);
}

/**
 * Turns `## [Unreleased]` into the heading of release `version` on `date`, which the next change
 * after it opens again. A changelog already cut for `version` (its newest entry, nothing under
 * Unreleased) comes back as it is, so a release stopped halfway runs again. Throws when there is
 * nothing to release, or the version is taken by an older entry or by one with lines after it.
 */
export function cutRelease(
	text: string,
	version: string,
	date: string
): string {
	const entries = parseChangelog(text);
	if (entries.some((e) => e.version === version)) {
		if (entries[0].version === version && !unreleased(text)) return text;
		throw new Error(
			entries[0].version === version
				? `CHANGELOG.md has ${version} already, and lines under ## [Unreleased] since: move them into ${version}, or release them as the next version`
				: `CHANGELOG.md already has ${version}, and newer versions`
		);
	}
	if (!unreleased(text))
		throw new Error(
			'CHANGELOG.md has nothing under ## [Unreleased] to release'
		);
	return text.replace(
		new RegExp(UNRELEASED.source, 'm'),
		`## [${version}] - ${date}`
	);
}

/** Compares two versions number by number: negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
	const x = a.split('.').map(Number);
	const y = b.split('.').map(Number);
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
	return 0;
}

/** Lists the entries newer than the version last seen; none for a reader who has seen nothing yet. */
export function entriesAfter(
	entries: ChangelogEntry[],
	seen: string | null
): ChangelogEntry[] {
	if (seen === null) return [];
	return entries.filter((e) => compareVersions(e.version, seen) > 0);
}
