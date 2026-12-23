import { describe, expect, it } from 'vitest';
import changelog from '../../../../CHANGELOG.md?raw';
import rootPackage from '../../../../package.json';
import {
	compareVersions,
	cutRelease,
	entriesAfter,
	parseChangelog,
	scanMarkdownFences,
	shiftReleaseHeadings,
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

function releaseStructureErrors(markdown: string): string[] {
	const errors: string[] = [];
	const { lines, unclosed } = scanMarkdownFences(markdown);
	if (unclosed) errors.push('unclosed fenced code block');

	const nonEmpty = lines.filter((l) => l.inFence || l.line.trim());

	nonEmpty.forEach(({ line, inFence }, i) => {
		if (inFence) return;
		if (line.startsWith('### ')) {
			const next = nonEmpty[i + 1];
			if (!next || (!next.inFence && next.line.startsWith('### ')))
				errors.push(`empty section: ${line}`);
			return;
		}
		if (line.startsWith('#### ')) {
			const next = nonEmpty[i + 1];
			if (!next || (!next.inFence && /^#{3,4} /.test(next.line)))
				errors.push(`empty subsection: ${line}`);
			return;
		}
		if (/^#{1,2} |^#{5,} /.test(line))
			errors.push(`unexpected heading: ${line}`);
	});

	return errors;
}

describe('release structure and heading shifting', () => {
	it('allows intro/section prose, #### subheadings, any part order, and column-0 fenced code blocks', () => {
		const markdown = `This release focuses on faster filtering and clearer comparison output.

### DeepSeek Harness

Large files stream progressively.

### Everywhere

#### Filtering

Short intro line for filtering.

- Filter ranges accept open bounds.

\`\`\`yaml
# comment inside fence
### not a heading
filter: ">=10"
\`\`\`

### Orca

- Tabs keep their scroll position.

### Command line

- \`report\` prints totals.`;
		expect(releaseStructureErrors(markdown)).toEqual([]);
	});

	it('rejects empty ### and #### headings, unclosed fences, and stray heading levels', () => {
		expect(releaseStructureErrors('### Everywhere\n### Web app\n- A.')).toEqual(
			['empty section: ### Everywhere']
		);
		expect(
			releaseStructureErrors('### Everywhere\n#### Empty\n### Web app\n- A.')
		).toEqual(['empty subsection: #### Empty']);
		expect(
			releaseStructureErrors('### Everywhere\n- A.\n\n```yaml\nx: 1')
		).toEqual(['unclosed fenced code block']);
		expect(
			releaseStructureErrors('### Everywhere\n- A.\n\n##### Too deep')
		).toEqual(['unexpected heading: ##### Too deep']);
	});

	it('shifts ### and #### headings down one level without touching fenced code blocks', () => {
		const input = `### Everywhere

#### Tables

- Example:

\`\`\`markdown
### Literal heading
#### Also literal
\`\`\``;
		expect(shiftReleaseHeadings(input)).toBe(`#### Everywhere

##### Tables

- Example:

\`\`\`markdown
### Literal heading
#### Also literal
\`\`\``);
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

	it('uses valid markdown structure with no empty sections, unclosed fences, or stray heading levels', () => {
		for (const markdown of [
			...entries.map((e) => e.markdown),
			unreleased(changelog) ?? ''
		])
			expect(releaseStructureErrors(markdown)).toEqual([]);
	});
});
