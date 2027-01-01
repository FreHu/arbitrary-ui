// Compares two texts line by line, as a side-by-side diff shows them: the lines both have, the ones
// only one has, and a line changed on both sides paired with what changed inside it. Rendering is
// the viewer's (TextDiff.svelte); this only says what goes where.
import { diffLines } from 'diff/lib/diff/line.js';
import { diffWordsWithSpace } from 'diff/lib/diff/word.js';
import { createTwoFilesPatch } from 'diff/lib/patch/create.js';

/** Says what a row of the diff is: a line both texts have, one only the first has, only the second, or one changed. */
export type DiffRowKind = 'same' | 'removed' | 'added' | 'changed';

/** Holds a row of the side-by-side diff: the line on each side it shows (0-based), where it has one. */
export interface DiffRow {
	kind: DiffRowKind;
	left?: number;
	right?: number;
}

/** Holds a range of a text, by UTF-16 offsets, end excluded: a changed word. */
export interface TextRange {
	start: number;
	end: number;
}

/** Holds what changed in one of the two texts: its lines that differ, and the words inside them. */
export interface DiffSide {
	/** Lists the lines (0-based) the other text doesn't have as they are: removed, added or changed. */
	lines: number[];
	/** Lists the words of its changed lines the other text doesn't have. */
	words: TextRange[];
}

/** Holds the comparison of two texts. */
export interface TextDiff {
	rows: DiffRow[];
	left: DiffSide;
	right: DiffSide;
	/** Counts the lines only the first text has, changed ones included. */
	removed: number;
	/** Counts the lines only the second text has, changed ones included. */
	added: number;
}

/** Gives up past this: two long texts with little in common take seconds to compare. */
const TIMEOUT_MS = 1500;

/**
 * Splits a text into its lines, each with the offset it starts at; a final line break ends a line, not one more.
 * A line ends at `\n` alone, as jsdiff ends it: the rows are numbered by jsdiff's count, so not by lines.ts.
 */
function newlineLines(text: string): { text: string; start: number }[] {
	const out: { text: string; start: number }[] = [];
	let start = 0;
	while (start < text.length) {
		const end = text.indexOf('\n', start);
		const stop = end < 0 ? text.length : end;
		out.push({ text: text.slice(start, stop).replace(/\r$/, ''), start });
		start = stop + 1;
	}
	return out;
}

/**
 * Compares two texts line by line, then the words of each line changed on both sides; undefined when
 * they differ too much to compare in time.
 */
export function textDiff(before: string, after: string): TextDiff | undefined {
	// A last line with a line break and one without are the same line: nobody sees the break.
	const changes = diffLines(before, after, {
		timeout: TIMEOUT_MS,
		ignoreNewlineAtEof: true
	});
	if (!changes) return undefined;
	const a = newlineLines(before);
	const b = newlineLines(after);
	const out: TextDiff = {
		rows: [],
		left: { lines: [], words: [] },
		right: { lines: [], words: [] },
		removed: 0,
		added: 0
	};
	let i = 0;
	let j = 0;
	for (let c = 0; c < changes.length; c++) {
		const change = changes[c];
		const count = change.count;
		if (!change.added && !change.removed) {
			for (let k = 0; k < count; k++)
				out.rows.push({ kind: 'same', left: i++, right: j++ });
			continue;
		}
		// Removed lines followed by added ones: the ones alike are the same lines changed, paired.
		const following =
			change.removed && changes[c + 1]?.added ? changes[++c] : undefined;
		const removed = change.removed ? count : 0;
		const added = change.added ? count : (following?.count ?? 0);
		const pairs = alike(
			a.slice(i, i + removed).map((l) => l.text),
			b.slice(j, j + added).map((l) => l.text)
		);
		const startI = i;
		const startJ = j;
		const removeTo = (end: number) => {
			for (; i < end; i++) {
				out.rows.push({ kind: 'removed', left: i });
				out.left.lines.push(i);
			}
		};
		const addTo = (end: number) => {
			for (; j < end; j++) {
				out.rows.push({ kind: 'added', right: j });
				out.right.lines.push(j);
			}
		};
		for (const [p, q] of pairs) {
			// The lines before a pair have nothing alike on the other side.
			removeTo(startI + p);
			addTo(startJ + q);
			out.rows.push({ kind: 'changed', left: i, right: j });
			markWords(a[i], b[j], out);
			out.left.lines.push(i++);
			out.right.lines.push(j++);
		}
		removeTo(startI + removed);
		addTo(startJ + added);
		out.removed += removed;
		out.added += added;
	}
	return out;
}

/** Pairs lines this alike (0 to 1) as one line changed; less alike, one was removed and another added. */
const ALIKE = 0.5;

/** Compares blocks past this many line pairs in order, not by likeness: the comparison grows as their product. */
const MAX_PAIRS = 40_000;

/** Lists the pairs of a string's characters next to each other, the measure of likeness. */
function bigrams(text: string): Map<string, number> {
	const out = new Map<string, number>();
	const s = text.trim();
	for (let k = 0; k < s.length - 1; k++) {
		const g = s.slice(k, k + 2);
		out.set(g, (out.get(g) ?? 0) + 1);
	}
	return out;
}

/** Measures how alike two lines are, 0 to 1: the share of character pairs they have in common (Dice). */
function likeness(a: Map<string, number>, b: Map<string, number>): number {
	let size = 0;
	let shared = 0;
	for (const n of a.values()) size += n;
	for (const n of b.values()) size += n;
	if (!size) return 1;
	for (const [g, n] of a) shared += Math.min(n, b.get(g) ?? 0);
	return (2 * shared) / size;
}

/**
 * Pairs the lines of a removed block with the added block that replaced it, each in its order, to
 * pair the most alike: `3. Book the cleaners.` with `2. Book the cleaners.`, not with the line that
 * took its place. Returns the pairs by their place in each block; a large block pairs in order.
 */
function alike(before: string[], after: string[]): [number, number][] {
	const n = before.length;
	const m = after.length;
	if (!n || !m) return [];
	if (n * m > MAX_PAIRS)
		return Array.from({ length: Math.min(n, m) }, (_, k) => [k, k]);
	const bb = before.map(bigrams);
	const ab = after.map(bigrams);
	// Best total likeness of the first p and q lines, as the longest common subsequence scores length.
	const score = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
	const sim = Array.from({ length: n }, () => new Float64Array(m));
	for (let p = 1; p <= n; p++)
		for (let q = 1; q <= m; q++) {
			const s = likeness(bb[p - 1], ab[q - 1]);
			sim[p - 1][q - 1] = s;
			score[p][q] = Math.max(
				score[p - 1][q],
				score[p][q - 1],
				s >= ALIKE ? score[p - 1][q - 1] + s : 0
			);
		}
	const pairs: [number, number][] = [];
	for (let p = n, q = m; p > 0 && q > 0;) {
		const s = sim[p - 1][q - 1];
		if (s >= ALIKE && score[p][q] === score[p - 1][q - 1] + s) {
			pairs.push([p - 1, q - 1]);
			p--;
			q--;
		} else if (score[p - 1][q] >= score[p][q - 1]) p--;
		else q--;
	}
	return pairs.reverse();
}

/** Marks the words two paired lines don't share, by their offsets in each text. */
function markWords(
	left: { text: string; start: number },
	right: { text: string; start: number },
	out: TextDiff
) {
	let at = 0;
	let bt = 0;
	for (const part of diffWordsWithSpace(left.text, right.text)) {
		const length = part.value.length;
		if (part.removed) {
			if (part.value.trim())
				out.left.words.push({
					start: left.start + at,
					end: left.start + at + length
				});
			at += length;
		} else if (part.added) {
			if (part.value.trim())
				out.right.words.push({
					start: right.start + bt,
					end: right.start + bt + length
				});
			bt += length;
		} else {
			at += length;
			bt += length;
		}
	}
}

/**
 * Writes the difference of two texts as a unified diff, as `git diff` and `patch` read it, three
 * lines of context around each change.
 */
export const unifiedDiff = (
	beforeName: string,
	afterName: string,
	before: string,
	after: string
) =>
	createTwoFilesPatch(
		beforeName,
		afterName,
		before,
		after,
		undefined,
		undefined,
		{
			context: CONTEXT_LINES
		}
	);

/** Keeps this many unchanged lines around each change when the rest fold away. */
export const CONTEXT_LINES = 3;

/** Holds a run of unchanged rows folded away: where it starts in the rows, and how many. */
export interface Fold {
	from: number;
	count: number;
}

/**
 * Lists the runs of unchanged rows to fold: all but `context` rows next to a change, and only runs
 * that would hide more than a couple of lines.
 */
export function foldsOf(
	rows: readonly DiffRow[],
	context = CONTEXT_LINES
): Fold[] {
	const folds: Fold[] = [];
	let i = 0;
	while (i < rows.length) {
		if (rows[i].kind !== 'same') {
			i++;
			continue;
		}
		let end = i;
		while (end < rows.length && rows[end].kind === 'same') end++;
		const from = i === 0 ? 0 : i + context;
		const to = end === rows.length ? end : end - context;
		if (to - from > 2) folds.push({ from, count: to - from });
		i = end;
	}
	return folds;
}
