import { describe, expect, it } from 'vitest';
import { combineFiles } from '../input/combine';
import {
	MarkdownDoc,
	markdownGlimpse,
	markdownHtml,
	parseMarkdown
} from './markdown';
import { parseResponse } from './wire';

const DOC = `---
title: Release notes
tags: [api, v2]
---
# Changes

Rows that changed, by id:

| Id | Name | Note |
|---:|------|------|
| 1 | Ann | a \\| pipe |
| 10 | Bob |

| Plan | Price |
|------|-------|
| Free | 0 |

Done.
`;

describe('parseMarkdown', () => {
	const doc = parseMarkdown(DOC);

	it('reads the front matter as fields', () => {
		expect(doc.frontMatter).toEqual({
			title: 'Release notes',
			tags: ['api', 'v2']
		});
	});

	it('keeps the text in order, each table lifted out as typed rows', () => {
		expect(doc.blocks.map((b) => b.kind)).toEqual([
			'text',
			'table',
			'table',
			'text'
		]);
		const [intro, ids, plans, outro] = doc.blocks;
		expect(intro).toEqual({
			kind: 'text',
			text: '# Changes\n\nRows that changed, by id:\n\n'
		});
		// Typed as a CSV's columns are; a short row lacks the cell; `\|` is a pipe; `|---:|` is no row.
		expect(ids).toMatchObject({
			kind: 'table',
			rows: [
				{
					Id: 1,
					Name: 'Ann',
					Note: 'a | pipe'
				},
				{ Id: 10, Name: 'Bob' }
			]
		});
		expect(plans).toMatchObject({
			kind: 'table',
			rows: [{ Plan: 'Free', Price: 0 }]
		});
		expect(outro).toEqual({ kind: 'text', text: '\n\nDone.\n' });
	});

	it('reads a cell as the text it shows, and keeps its markdown to render', () => {
		// A link in the text before the table, as any README has: its destination is no cell's text.
		const [, table] = parseMarkdown(
			'See [the guide](https://example.com/guide).\n\n'
				+ '| **Approach** | Friction |\n|---|---|\n'
				+ '| **GitLens** | Medium &amp; `slow` |\n'
				+ '| [Fresh File Explorer](#features "Docs") | Low |\n'
		).blocks;
		expect(table).toEqual({
			kind: 'table',
			rows: [
				{ Approach: 'GitLens', Friction: 'Medium & slow' },
				{ Approach: 'Fresh File Explorer', Friction: 'Low' }
			],
			markup: {
				Approach: {
					GitLens: '**GitLens**',
					'Fresh File Explorer': '[Fresh File Explorer](#features "Docs")'
				},
				Friction: { 'Medium & slow': 'Medium &amp; `slow`' }
			}
		});
	});

	it('leaves a table inside a list where it is, and front matter that isn’t YAML as text', () => {
		const listed = parseMarkdown(
			'- item\n\n  | a | b |\n  |---|---|\n  | 1 | 2 |\n'
		);
		expect(listed.blocks.map((b) => b.kind)).toEqual(['text']);
		const notYaml = parseMarkdown('---\n: : nope\n---\nText');
		expect(notYaml.frontMatter).toBeUndefined();
		expect(notYaml.blocks).toEqual([
			{ kind: 'text', text: '---\n: : nope\n---\nText' }
		]);
	});

	it('is chosen by the file’s name only, never guessed from text', () => {
		expect(parseResponse(DOC, 'notes.md').value).toBeInstanceOf(MarkdownDoc);
		// Without the name it's text that isn't data, not markdown guessed at.
		expect(() =>
			parseResponse('# Title\n\nSome *text*', 'notes.json')
		).toThrow();
		expect(() => parseResponse('# Title\n\nSome *text*')).toThrow();
	});

	it('opens alone, and stays out of a comparison', () => {
		const one = combineFiles([{ name: 'README.md', text: DOC }]);
		expect(one.text).toBe(DOC);
		const two = combineFiles([
			{ name: 'a.json', text: '{"x":1}' },
			{ name: 'README.md', text: DOC }
		]);
		expect(two.skipped.map((s) => s.name)).toEqual(['README.md']);
	});
});

describe('markdownGlimpse', () => {
	const glimpse = (text: string) =>
		markdownGlimpse(text, (rows) => `[table, ${rows} rows]`);

	it('shows a table as its caption, and the text around it as read', () => {
		expect(
			glimpse(
				'| Year | Dividend |\n| ---- | -------: |\n| 2023 | 0.15 USD |\n| 2024 | 1.86 USD |\n\n_Paid to the registered address._'
			)
		).toBe('[table, 2 rows]\nPaid to the registered address.');
	});

	it('drops the markers: headings, emphasis, quotes, code, a link’s destination', () => {
		expect(
			glimpse(
				'## Bob Berg\n\n- Class A\n- Voting: no\n\n> Pledged to *ČSOB*.\n\nSee `pledge.pdf` and [the register](https://example.com "Register") &amp; more.'
			)
		).toBe(
			'Bob Berg\n• Class A\n• Voting: no\nPledged to ČSOB.\nSee pledge.pdf and the register & more.'
		);
	});
});

describe('markdownHtml', () => {
	const md =
		'![Logo](https://cdn.example.com/logo.png "Our logo") ![](//cdn.example.com/x.png) ![beside](img/a.png)';

	it('an image on the web is a link to it, so the page loads nothing from the web', () => {
		const html = markdownHtml(md);
		expect(html).toContain(
			'<a href="https://cdn.example.com/logo.png" class="au-image-link">Logo</a>'
		);
		expect(html).toContain(
			'<a href="//cdn.example.com/x.png" class="au-image-link">//cdn.example.com/x.png</a>'
		);
		expect(html).not.toMatch(/<img src="(https:)?\/\//);
		// Beside the data: nothing to tell anyone.
		expect(html).toContain('<img src="img/a.png" alt="beside" />');
	});

	it('shows it when the reader turned web images on, telling its site nothing of the page', () => {
		expect(markdownHtml(md, { webImages: true })).toContain(
			'<img src="https://cdn.example.com/logo.png" alt="Logo" title="Our logo" referrerpolicy="no-referrer" loading="lazy" />'
		);
	});
});
