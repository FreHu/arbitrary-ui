import { describe, expect, it } from 'vitest';
import { foldsOf, textDiff, type DiffRow } from './text-diff';

/** Writes the rows as `kind left/right`, 1-based as the lines are numbered, `-` for a side without one. */
const rowsOf = (rows: readonly DiffRow[]) =>
	rows.map(
		(r) =>
			`${r.kind} ${r.left === undefined ? '-' : r.left + 1}/${r.right === undefined ? '-' : r.right + 1}`
	);

describe('a text diff', () => {
	it('lines both texts have side by side, a changed line paired with its new one, the rest on one side', () => {
		const d = textDiff(
			'# Plan\nPack on Friday.\nCall Ann.\n',
			'# Plan\nPack on Thursday.\nBook the van.\nCall Ann.\n'
		)!;
		expect(rowsOf(d.rows)).toEqual([
			'same 1/1',
			'changed 2/2',
			'added -/3',
			'same 3/4'
		]);
		expect([d.removed, d.added]).toEqual([1, 2]);
		expect(d.left.lines).toEqual([1]);
		expect(d.right.lines).toEqual([1, 2]);
	});

	it('marks the words that changed in a changed line, by where they are in each text', () => {
		const before = '# Plan\nPack on Friday.\n';
		const after = '# Plan\nPack on Thursday.\n';
		const d = textDiff(before, after)!;
		const words = (text: string, ranges: { start: number; end: number }[]) =>
			ranges.map((r) => text.slice(r.start, r.end));
		expect(words(before, d.left.words)).toEqual(['Friday']);
		expect(words(after, d.right.words)).toEqual(['Thursday']);
	});

	it('nothing differs between equal texts, nor for a final line break one has and the other not', () => {
		expect(
			textDiff('a\nb\n', 'a\nb\n')!.rows.every((r) => r.kind === 'same')
		).toBe(true);
		const d = textDiff('a\nb', 'a\nb\n')!;
		expect([d.added, d.removed]).toEqual([0, 0]);
	});

	it('reads lines ending in CRLF as the lines they are', () => {
		const d = textDiff('a\r\nb\r\n', 'a\r\nc\r\n')!;
		expect(rowsOf(d.rows)).toEqual(['same 1/1', 'changed 2/2']);
		expect(d.left.words.map((w) => 'a\r\nb\r\n'.slice(w.start, w.end))).toEqual(
			['b']
		);
	});

	it('pairs a changed line with the most alike of the lines that replaced it, in order', () => {
		const d = textDiff(
			'1. Call Ann.\n2. Cancel the internet.\n3. Book the cleaners.\n',
			'1. Call Ann.\n2. Book the cleaners.\n'
		)!;
		expect(rowsOf(d.rows)).toEqual(['same 1/1', 'removed 2/-', 'changed 3/2']);
	});

	it('a line replaced by one nothing like it: removed and added, not changed', () => {
		expect(
			rowsOf(textDiff('a\nPack on Friday.\nz\n', 'a\n42\nz\n')!.rows)
		).toEqual(['same 1/1', 'removed 2/-', 'added -/2', 'same 3/3']);
	});

	it('an empty text against one with lines: every line added', () => {
		expect(rowsOf(textDiff('', 'a\nb')!.rows)).toEqual([
			'added -/1',
			'added -/2'
		]);
	});
});

describe('folding unchanged lines', () => {
	const rows = (kinds: string) =>
		[...kinds].map(
			(k) => ({ kind: k === 's' ? 'same' : 'changed' }) as DiffRow
		);

	it('keeps three lines around each change and folds the rest of a long run', () => {
		expect(foldsOf(rows('ssssssssscsssssssss'))).toEqual([
			{ from: 0, count: 6 },
			{ from: 13, count: 6 }
		]);
	});
	it('folds nothing that would hide only a line or two', () => {
		expect(foldsOf(rows('sssssscssssss'))).toEqual([
			{ from: 0, count: 3 },
			{ from: 10, count: 3 }
		]);
		expect(foldsOf(rows('scssss'))).toEqual([]);
	});
});
