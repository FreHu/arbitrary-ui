import { describe, expect, it } from 'vitest';
import {
	markdownHeadings,
	parseMarkdown
} from '@arbitrary-ui/core/infer/markdown';
import {
	dashHeadings,
	contentsOf,
	contentsTree,
	embedShift,
	hasContents,
	headingRows,
	levelAbove,
	opensWithHeading,
	textPlaces,
	placedHeadings,
	topLevel
} from './markdown-contents';

const read = (text: string) => parseMarkdown(text);
const headingsOf = (text: string) => markdownHeadings(read(text));
const textsOf = (text: string, entries: number[]) => {
	const headings = headingsOf(text);
	return entries.map((i) => headings[i].text);
};

/** Writes a title, then `n` sections each with one subsection. */
const long = (n: number) =>
	[
		'# Release notes',
		...Array.from(
			{ length: n },
			(_, i) => `## Version ${i + 1}\n\nText.\n\n### Fixed in ${i + 1}\n\nText.`
		)
	].join('\n\n');

describe('which headings a markdown document has contents for', () => {
	it('lists every heading but the title, which is listed apart', () => {
		const md = '# Notes\n\n## One\n\n## Two\n\n## Three\n';
		expect(textsOf(md, contentsOf(headingsOf(md)))).toEqual([
			'One',
			'Two',
			'Three'
		]);
	});

	it('has none for a document with two headings under its title, some for three', () => {
		expect(hasContents(headingsOf('# Notes\n\n## One\n\n## Two\n'))).toBe(
			false
		);
		expect(
			hasContents(headingsOf('# Notes\n\n## One\n\n## Two\n\n## Three\n'))
		).toBe(true);
	});

	it('counts a first heading as an entry when others of its level follow', () => {
		expect(hasContents(headingsOf('# A\n\n# B\n\n# C\n'))).toBe(true);
	});
});

describe('the dashes on an outline’s rail', () => {
	it('are the title and the top level under it, not the deeper ones', () => {
		const md = long(3);
		const headings = headingsOf(md);
		expect(textsOf(md, dashHeadings(headings, contentsOf(headings)))).toEqual([
			'Release notes',
			'Version 1',
			'Version 2',
			'Version 3'
		]);
	});

	it('are the top level alone in a document without a title', () => {
		const md = '## One\n\n### A\n\n## Two\n\n## Three\n';
		const headings = headingsOf(md);
		expect(textsOf(md, dashHeadings(headings, contentsOf(headings)))).toEqual([
			'One',
			'Two',
			'Three'
		]);
	});

	it('sit where the text before their heading puts them, a table by its rows', () => {
		const doc = read(
			[
				'# T',
				'x'.repeat(100),
				'## A',
				`| a |\n| - |\n${'| 1 |\n'.repeat(50)}`,
				'## B'
			].join('\n\n')
		);
		const places = textPlaces(doc, markdownHeadings(doc));
		expect(places[0]).toBe(0);
		expect(places[1]).toBeGreaterThan(0);
		expect(places[1]).toBeLessThan(0.2);
		// The table's rows push B close to the end.
		expect(places[2]).toBeGreaterThan(0.8);
		expect(places[2]).toBeLessThanOrEqual(1);
	});
});

describe("a heading list's filter", () => {
	const md = long(12);
	const headings = headingsOf(md);
	const all = contentsOf(headingsOf(md));
	const listed = [0, 1];

	it('shows what is listed while nothing is typed, blanks aside', () => {
		expect(headingRows(headings, listed, all, '')).toBe(listed);
		expect(headingRows(headings, listed, all, '   ')).toBe(listed);
	});

	it('keeps the headings holding the query, deeper ones too', () => {
		const rows = headingRows(headings, listed, all, 'fixed in 1');
		expect(rows.map((i) => headings[i].text)).toEqual([
			'Fixed in 1',
			'Fixed in 10',
			'Fixed in 11',
			'Fixed in 12'
		]);
	});

	it('ignores case and accents', () => {
		const accented = headingsOf('# Přehled\n\n## Žofie\n');
		expect(headingRows(accented, [], [0, 1], 'ZOFIE')).toEqual([1]);
		expect(headingRows(accented, [], [0, 1], 'prehled')).toEqual([0]);
	});

	it('finds nothing for words no heading holds', () => {
		expect(headingRows(headings, listed, all, 'nothing like it')).toEqual([]);
	});
});

describe('the level a list indents from', () => {
	it('is the shallowest of its entries, the title apart', () => {
		const headings = headingsOf('# T\n\n### A\n\n#### B\n');
		expect(topLevel(headings, [0, 1, 2], 0)).toBe(3);
		expect(topLevel(headings, [0, 1, 2], -1)).toBe(1);
	});
});

describe('an embedded markdown file in the outline', () => {
	const page = read(
		'# Backlog\n\nIntro.\n\n## Tracks\n\n[Decisions](decisions.md "embed")\n\n[Views](views.md "embed")\n\n## After\n'
	);
	const embeds = page.blocks.flatMap((b, i) => (b.kind === 'embed' ? [i] : []));
	const decisions = read('# Decisions\n\n## Decided\n\n## Open\n');
	const views = read('# Views\n\n## Tables\n');

	it('sits a level under the heading above the embed', () => {
		expect(levelAbove(page, embeds[0])).toBe(2);
		expect(embedShift(2, decisions)).toBe(2);
		expect(embedShift(0, decisions)).toBe(0);
		expect(embedShift(1, read('### Deep\n'))).toBe(0);
	});

	it("lists its headings in the embed's place, at the levels they show at", () => {
		const placed = placedHeadings(
			page,
			new Map([
				[embeds[1], views],
				[embeds[0], decisions]
			])
		);
		expect(placed.map((h) => [h.text, h.level, h.embed])).toEqual([
			['Backlog', 1, undefined],
			['Tracks', 2, undefined],
			['Decisions', 3, embeds[0]],
			['Decided', 4, embeds[0]],
			['Open', 4, embeds[0]],
			['Views', 3, embeds[1]],
			['Tables', 4, embeds[1]],
			['After', 2, undefined]
		]);
		expect(hasContents(placed)).toBe(true);
		expect(hasContents(markdownHeadings(page))).toBe(false);
	});

	it('stands for the file by its heading only when it opens with one', () => {
		expect(opensWithHeading(decisions)).toBe(true);
		expect(opensWithHeading(read('Intro first.\n\n# Then a title\n'))).toBe(
			false
		);
	});
});

describe('a table of contents the text asks for', () => {
	it('nests each heading under the last shallower one, the title apart', () => {
		const h = headingsOf('# T\n\n## A\n\n### B\n\n#### C\n\n## D\n\n### E\n');
		const text = (nodes: ReturnType<typeof contentsTree>): unknown[] =>
			nodes.map((n) => [
				h[n.i].text,
				...(n.under.length ? [text(n.under)] : [])
			]);
		expect(text(contentsTree(h))).toEqual([
			['A', [['B', [['C']]]]],
			['D', [['E']]]
		]);
	});
});
