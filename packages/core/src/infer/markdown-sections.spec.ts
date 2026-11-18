import { describe, expect, it } from 'vitest';
import { locate } from './locate';
import {
	MarkdownDoc,
	markdownHeadings,
	markdownParts,
	parseMarkdown
} from './markdown';
import {
	headingIndexAt,
	markdownPartAt,
	markdownSection,
	matchOffset
} from './markdown-sections';

/** A query log as a database tool writes one: a heading per query, its SQL, its result. */
const LOG = `## 09:15:54 · bikes-prod · rides per day

\`\`\`sql
select day, count(*) rides from ride group by day
\`\`\`

| day | rides |
|---|---|
| 2026-10-30 | 1124 |

_1 rows · 1.6 s_

## 09:18:42 · bikes-test · **clone** ticket

\`\`\`sql
insert into ticket select * from ticket
\`\`\`

> **Error:** duplicate key

_0 rows · 0.4 s_
`;

const CHANGELOG = `# Changelog

All notable changes.

## [3.4.2] - 2026-11-11

### Added

- CSV export

### Fixed

- A crash

Setext too
----------
`;

describe('markdownHeadings', () => {
	it('lists each heading with its level, the text it shows and its element', () => {
		const doc = parseMarkdown(LOG);
		expect(markdownHeadings(doc)).toEqual([
			{
				level: 2,
				text: '09:15:54 · bikes-prod · rides per day',
				block: 0,
				part: 0,
				start: 0
			},
			{
				level: 2,
				text: '09:18:42 · bikes-test · clone ticket',
				block: 2,
				part: 1,
				start: expect.any(Number) as number
			}
		]);
	});

	it('reads levels from both heading syntaxes', () => {
		const doc = parseMarkdown(CHANGELOG);
		expect(markdownHeadings(doc).map((h) => [h.level, h.text])).toEqual([
			[1, 'Changelog'],
			[2, '[3.4.2] - 2026-11-11'],
			[3, 'Added'],
			[3, 'Fixed'],
			[2, 'Setext too']
		]);
	});

	it("numbers a heading's element as the layout does, so locate finds the heading", () => {
		const doc = parseMarkdown(LOG);
		const h = markdownHeadings(doc)[1];
		const range = locate(LOG, ['blocks', h.block, 'text', h.part], 'markdown');
		expect(LOG.slice(range!.start, range!.end)).toBe(
			'## 09:18:42 · bikes-test · **clone** ticket'
		);
	});

	it('reads a document made from its blocks too', () => {
		const read = parseMarkdown(LOG);
		const made = new MarkdownDoc(undefined, read.blocks);
		expect(markdownHeadings(made)).toEqual(markdownHeadings(read));
	});

	it("names a fenced block's language", () => {
		const parts = markdownParts(parseMarkdown(LOG))[0]!;
		expect(parts.map((p) => [p.type, p.lang])).toEqual([
			['atxHeading', undefined],
			['codeFenced', 'sql']
		]);
	});
});

describe('markdownSection', () => {
	const doc = parseMarkdown(LOG);

	it('names an element by the heading above it', () => {
		expect(markdownSection(doc, ['blocks', 0, 'text', 1])).toBe(
			'09:15:54 · bikes-prod · rides per day'
		);
	});

	it("names a table's rows by the heading before the table", () => {
		expect(markdownSection(doc, ['blocks', 1, 'rows', 0, 'day'])).toBe(
			'09:15:54 · bikes-prod · rides per day'
		);
	});

	it('tells apart the sections one text block holds, by element or by offset', () => {
		// Block 2 is the first entry's tail and the second entry's head.
		expect(markdownSection(doc, ['blocks', 2, 'text', 0])).toBe(
			'09:15:54 · bikes-prod · rides per day'
		);
		expect(markdownSection(doc, ['blocks', 2, 'text', 2])).toBe(
			'09:18:42 · bikes-test · clone ticket'
		);
		const block = doc.blocks[2] as { text: string };
		const at = block.text.indexOf('duplicate key');
		expect(markdownSection(doc, ['blocks', 2, 'text'], at)).toBe(
			'09:18:42 · bikes-test · clone ticket'
		);
		expect(markdownPartAt(doc, ['blocks', 2, 'text'], at)?.type).toBe(
			'blockQuote'
		);
		expect(markdownSection(doc, ['blocks', 2, 'text'], 0)).toBe(
			'09:15:54 · bikes-prod · rides per day'
		);
	});

	it('nests under the headings above, leaving out the title', () => {
		const log = parseMarkdown(CHANGELOG);
		const fixed = markdownHeadings(log)[3];
		expect(
			markdownSection(log, ['blocks', fixed.block, 'text', fixed.part + 1])
		).toBe('[3.4.2] - 2026-11-11 › Fixed');
		expect(markdownSection(log, ['blocks', 0, 'text', 0])).toBe('Changelog');
		expect(markdownSection(log, ['blocks', 0, 'text', 1])).toBe('Changelog');
	});

	it('has none above the first heading or in the front matter', () => {
		const d = parseMarkdown('---\na: 1\n---\nIntro.\n\n## One\n\nText.\n');
		expect(markdownSection(d, ['frontMatter', 'a'])).toBeUndefined();
		expect(markdownSection(d, ['blocks', 0, 'text', 0])).toBeUndefined();
		expect(headingIndexAt(d, ['blocks', 0, 'text', 2])).toBe(0);
	});
});

describe('matchOffset', () => {
	it("finds a match in the value's text, its snippet cut or not", () => {
		const whole = 'aaaa needle bbbb';
		expect(matchOffset(whole, { text: whole, ranges: [[5, 11]] })).toBe(5);
		expect(
			matchOffset(whole, {
				text: 'a needle b',
				ranges: [[2, 8]],
				cutStart: true
			})
		).toBe(5);
	});
});
