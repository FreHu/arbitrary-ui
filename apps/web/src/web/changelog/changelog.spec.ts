import { describe, expect, it } from 'vitest';
import changelog from '../../../../../CHANGELOG.md?raw';
import rootPackage from '../../../../../package.json';
import {
	CHANGELOG_PARTS,
	compareVersions,
	cutRelease,
	entriesAfter,
	parseChangelog,
	unreleased
} from './changelog';

const TEXT = `# Changelog

Notes before the first heading are ignored.

## [Unreleased]

- Tables sort by several columns.

## [0.10.0] - 2026-11-17

- A pie chart's menu sorts its slices.

## [0.9.1] - 2026-11-16
- Markdown shows callouts.
- Formulas draw.

## [0.9.0] - 2026-11-15

`;

describe('parseChangelog', () => {
	it('reads each release and what is under it, in the file’s order, without Unreleased', () => {
		expect(parseChangelog(TEXT)).toEqual([
			{
				version: '0.10.0',
				date: '2026-11-17',
				markdown: "- A pie chart's menu sorts its slices."
			},
			{
				version: '0.9.1',
				date: '2026-11-16',
				markdown: '- Markdown shows callouts.\n- Formulas draw.'
			}
		]);
	});

	it('skips a release with nothing under it, and any other heading', () => {
		expect(
			parseChangelog('## [0.1.0] - 2026-11-15\n\n## Later\n- x\n')
		).toEqual([]);
		expect(parseChangelog('## [0.1.0] - 2026-11-15\n### Fixes\n- x')).toEqual([
			{ version: '0.1.0', date: '2026-11-15', markdown: '### Fixes\n- x' }
		]);
	});

	it('reads Windows line endings and does not throw on nothing', () => {
		expect(parseChangelog('## [0.1.0] - 2026-11-15\r\n- x\r\n')).toEqual([
			{ version: '0.1.0', date: '2026-11-15', markdown: '- x' }
		]);
		expect(parseChangelog('')).toEqual([]);
	});
});

describe('unreleased', () => {
	it('reads what is under Unreleased, or nothing without the heading', () => {
		expect(unreleased(TEXT)).toBe('- Tables sort by several columns.');
		expect(unreleased('## [0.1.0] - 2026-11-15\n- x')).toBeUndefined();
	});
});

describe('cutRelease', () => {
	it('turns Unreleased into the release, which then leads the list', () => {
		const cut = cutRelease(TEXT, '0.11.0', '2026-11-20');
		expect(unreleased(cut)).toBeUndefined();
		expect(parseChangelog(cut)[0]).toEqual({
			version: '0.11.0',
			date: '2026-11-20',
			markdown: '- Tables sort by several columns.'
		});
	});

	it('refuses an empty Unreleased, none at all, or a version already released', () => {
		expect(() =>
			cutRelease(
				'## [Unreleased]\n\n## [0.1.0] - 2026-11-15\n- x',
				'0.2.0',
				'2026-11-20'
			)
		).toThrow(/nothing/);
		expect(() => cutRelease('# Changelog\n', '0.2.0', '2026-11-20')).toThrow(
			/nothing/
		);
		expect(() => cutRelease(TEXT, '0.9.1', '2026-11-20')).toThrow(/already/);
	});

	it('leaves a changelog already cut for the version, so a stopped release runs again', () => {
		const cut = cutRelease(TEXT, '0.11.0', '2026-11-20');
		expect(cutRelease(cut, '0.11.0', '2026-11-21')).toBe(cut);
	});

	it('refuses a cut version with lines under Unreleased since, or an older version', () => {
		const cut = cutRelease(TEXT, '0.11.0', '2026-11-20');
		const more = cut.replace(
			'# Changelog\n',
			'# Changelog\n\n## [Unreleased]\n\n- More.\n'
		);
		expect(() => cutRelease(more, '0.11.0', '2026-11-21')).toThrow(
			/Unreleased/
		);
		expect(() => cutRelease(cut, '0.10.0', '2026-11-21')).toThrow(
			/newer versions/
		);
	});
});

describe('entriesAfter', () => {
	const entries = parseChangelog(TEXT);

	it('lists the releases newer than the one seen, by number, not by text', () => {
		expect(entriesAfter(entries, '0.9.1').map((e) => e.version)).toEqual([
			'0.10.0'
		]);
		expect(entriesAfter(entries, '0.10.0')).toEqual([]);
		expect(entriesAfter(entries, '0.2.0')).toHaveLength(2);
	});

	it('lists none on a first visit, which has no old version to compare with', () => {
		expect(entriesAfter(entries, null)).toEqual([]);
	});

	it('compares versions number by number', () => {
		expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
		expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
	});
});

describe('CHANGELOG.md', () => {
	const entries = parseChangelog(changelog);

	it('lists releases newest first, one heading each', () => {
		const versions = entries.map((e) => e.version);
		expect(versions).toEqual(
			[...new Set(versions)].sort(compareVersions).reverse()
		);
		const dates = entries.map((e) => e.date);
		expect(dates).toEqual([...dates].sort().reverse());
	});

	it('has no heading but Unreleased and releases, whose lines would be lost', () => {
		const other = changelog
			.split(/\r?\n/)
			.filter((l) => /^##[ \t]/.test(l))
			.filter(
				(l) =>
					!/^## \[Unreleased\]$/.test(l)
					&& !/^## \[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}$/.test(l)
			);
		expect(other).toEqual([]);
	});

	it('has a release or changes waiting for one', () => {
		expect(entries.length > 0 || !!unreleased(changelog)).toBe(true);
	});

	it('has the newest release at the version every manifest holds', () => {
		expect(entries[0]?.version ?? rootPackage.version).toBe(
			rootPackage.version
		);
	});

	it('dates are real days, none in the future', () => {
		// A day's grace: where the author is, it can already be tomorrow in UTC's terms.
		const today = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
		const real = (date: string) =>
			new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
		const wrong = entries
			.map((e) => e.date)
			.filter((date) => !real(date) || date > today);
		expect(wrong).toEqual([]);
	});

	it('is plain markdown bullets, one change each, under the parts they change, the usual ones in order', () => {
		for (const markdown of [
			...entries.map((e) => e.markdown),
			unreleased(changelog) ?? ''
		]) {
			const lines = markdown.split('\n').filter((l) => l.trim());
			expect(lines.filter((l) => !/^(- \S|\s{2,}\S|### )/.test(l))).toEqual([]);
			const parts = lines
				.filter((l) => l.startsWith('### '))
				.map((l) => l.slice(4));
			// A version from before the parts has none; one with parts has no bullet above them.
			if (!parts.length) continue;
			expect(lines[0]).toMatch(/^### /);
			// The usual parts keep their order; any other part may stand anywhere among them.
			const usual = parts.filter((p) => CHANGELOG_PARTS.includes(p));
			expect(usual).toEqual(CHANGELOG_PARTS.filter((p) => usual.includes(p)));
			// No part left empty: a bullet follows each heading.
			const empty = lines.filter(
				(l, i) => l.startsWith('### ') && !lines[i + 1]?.startsWith('- ')
			);
			expect(empty).toEqual([]);
		}
	});
});
