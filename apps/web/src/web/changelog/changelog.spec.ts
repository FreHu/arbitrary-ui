import { describe, expect, it } from 'vitest';
import changelog from '../../../../../CHANGELOG.md?raw';
import { entriesAfter, parseChangelog } from './changelog';

const TEXT = `# Changelog

Notes before the first release are ignored.

## 2026-11-17

- A pie chart's menu sorts its slices.

## 2026-11-16
- Markdown shows callouts.
- Formulas draw.

## 2026-11-15

`;

describe('parseChangelog', () => {
	it('reads a dated heading and what is under it, in the file’s order', () => {
		expect(parseChangelog(TEXT)).toEqual([
			{
				date: '2026-11-17',
				markdown: "- A pie chart's menu sorts its slices."
			},
			{
				date: '2026-11-16',
				markdown: '- Markdown shows callouts.\n- Formulas draw.'
			}
		]);
	});

	it('skips a release with nothing under it, and any other heading', () => {
		expect(parseChangelog('## 2026-11-15\n\n## Later\n- x\n')).toEqual([]);
		expect(parseChangelog('## 2026-11-15\n### Fixes\n- x')).toEqual([
			{ date: '2026-11-15', markdown: '### Fixes\n- x' }
		]);
	});

	it('reads Windows line endings and does not throw on nothing', () => {
		expect(parseChangelog('## 2026-11-15\r\n- x\r\n')).toEqual([
			{ date: '2026-11-15', markdown: '- x' }
		]);
		expect(parseChangelog('')).toEqual([]);
	});
});

describe('entriesAfter', () => {
	const entries = parseChangelog(TEXT);

	it('lists the entries newer than the one seen', () => {
		expect(entriesAfter(entries, '2026-11-16').map((e) => e.date)).toEqual([
			'2026-11-17'
		]);
		expect(entriesAfter(entries, '2026-11-17')).toEqual([]);
		expect(entriesAfter(entries, '2026-01-01')).toHaveLength(2);
	});

	it('lists none on a first visit, which has no old version to compare with', () => {
		expect(entriesAfter(entries, null)).toEqual([]);
	});
});

describe('CHANGELOG.md', () => {
	const entries = parseChangelog(changelog);

	it('has entries', () => {
		expect(entries.length).toBeGreaterThan(0);
	});

	it('lists releases newest first, one per date', () => {
		const dates = entries.map((e) => e.date);
		expect(dates).toEqual([...new Set(dates)].sort().reverse());
	});

	it('dates are real days, none in the future', () => {
		// A day's grace: where the author is, it can already be tomorrow in UTC's terms.
		const today = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
		for (const { date } of entries) {
			expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(
				date
			);
			expect(date <= today).toBe(true);
		}
	});

	it('is plain markdown bullets, one change each', () => {
		for (const { markdown } of entries)
			for (const line of markdown.split('\n').filter((l) => l.trim()))
				expect(line, line).toMatch(/^(- \S|\s{2,}\S)/);
	});
});
