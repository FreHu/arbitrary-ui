import { describe, expect, it } from 'vitest';
import { combineFiles } from '../input/combine';
import {
	fenceNamed,
	fenceOpening,
	MarkdownDoc,
	markdownDocHtml,
	markdownGlimpse,
	markdownHtml,
	parseMarkdown,
	soleFence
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

	it('lifts out a table of contents marker alone in its paragraph, as GitLab, MkDocs, Typora and VitePress write it', () => {
		for (const marker of ['[[_TOC_]]', '[TOC]', '[[toc]]', '[toc]'])
			expect(
				parseMarkdown(`# T\n\n${marker}\n\n## A\n`).blocks.map((b) => b.kind)
			).toEqual(['text', 'contents', 'text']);
		const kinds = (text: string) =>
			parseMarkdown(text).blocks.map((b) => b.kind);
		// In a sentence, a link its definition makes, Azure DevOps' subpages: text as written.
		expect(kinds('See [TOC] here.\n')).toEqual(['text']);
		expect(kinds('[TOC]\n\n[toc]: https://example.com\n')).toEqual(['text']);
		expect(kinds('[[_TOSP_]]\n')).toEqual(['text']);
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
					0: '**GitLens**',
					1: '[Fresh File Explorer](#features "Docs")'
				},
				Friction: { 0: 'Medium &amp; `slow`' }
			},
			names: ['Approach', 'Friction'],
			decimals: {}
		});
	});

	it('leaves a table inside the text’s own HTML in the text, and lifts the next one out', () => {
		const doc = parseMarkdown(
			'<details>\n<summary>Hours</summary>\n\n| Day | Hours |\n|---|---|\n| Mon | 6–22 |\n\n</details>\n\n<img src="a.png">\n\n| x |\n|---|\n| 1 |\n'
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'table']);
		expect((doc.blocks[0] as { text: string }).text).toContain('| Mon |');
	});

	it('shows the text’s HTML as written unless a sanitizer keeps it', () => {
		const md = 'Press <kbd>P</kbd>.';
		expect(markdownHtml(md)).toContain('&lt;kbd&gt;');
		expect(
			markdownHtml(md, { sanitize: (h) => h.replace('<kbd>', '<kbd data-ok>') })
		).toContain('<kbd data-ok>P</kbd>');
	});

	it("takes a table cell's escaped pipe for a pipe in code too, in its text and as it renders", () => {
		const [table] = parseMarkdown(
			'| A | B |\n| - | - |\n| `"a" \\| "b"` | **c** \\| `d\\|e` |\n'
		).blocks;
		expect(table).toMatchObject({
			rows: [{ A: '"a" | "b"', B: 'c | d|e' }],
			markup: { A: { 0: '`"a" | "b"`' }, B: { 0: '**c** | `d|e`' } }
		});
	});

	it('leaves a table inside a list where it is', () => {
		const listed = parseMarkdown(
			'- item\n\n  | a | b |\n  |---|---|\n  | 1 | 2 |\n'
		);
		expect(listed.blocks.map((b) => b.kind)).toEqual(['text']);
	});

	it('keeps front matter that isn’t YAML or TOML as its text, with the line of the file that breaks it', () => {
		const doc = parseMarkdown(
			'---\ntitle: a\nstatus: decided: vendored\n---\nText'
		);
		expect(doc.frontMatter).toBe('title: a\nstatus: decided: vendored');
		expect(doc.frontMatterError).toMatch(
			/at line 3, column 9:\s+status: decided: vendored/
		);
		expect(doc.blocks).toEqual([{ kind: 'text', text: 'Text' }]);
		const toml = parseMarkdown('+++\na = = 1\n+++\nText');
		expect(toml.frontMatter).toBe('a = = 1');
		expect(toml.frontMatterError).toMatch(/at line 2/);
		expect(parseMarkdown('---\na: 1\n---\n').frontMatterError).toBeUndefined();
	});

	it('renders its text in one pass: references reach across tables, footnotes number through the file', () => {
		const doc = parseMarkdown(
			'Low shelves[^w], see [the plan][plan].\n| a |\n|---|\n| 1 |\n\nThen[^h].\n\n| b |\n|---|\n| 2 |\n\n[^h]: Heavy.\n\n[^w]: Over 30 kg.\n\n[plan]: https://example.com/plan\n'
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual([
			'text',
			'table',
			'text',
			'table',
			'text'
		]);
		const html = markdownDocHtml(doc);
		expect(html.blocks[1]).toBeUndefined();
		expect(html.blocks[0]).toContain('href="https://example.com/plan"');
		expect(html.blocks[0]).toMatch(/href="#user-content-fn-w"[^>]*>1</);
		expect(html.blocks[2]).toMatch(/href="#user-content-fn-h"[^>]*>2</);
		// The definitions show nothing where they are; the notes list once, in citation order.
		expect(html.blocks[4]?.trim()).toBe('');
		expect(html.footnotes).toMatch(
			/fn-w">\s*<p>Over 30 kg\.[\s\S]*fn-h">\s*<p>Heavy\./
		);
		expect(Object.values(html).join()).not.toContain('');
	});

	it('lifts a fenced block of JSON or CSV out as the data it holds', () => {
		const doc = parseMarkdown(
			'# Order\n\n```json\n{"id": 946, "by": "customer"}\n```\n\nAs a row:\n\n~~~csv\nid,"Unit price"\n946,1274.50\n~~~\n'
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual([
			'text',
			'data',
			'text',
			'data'
		]);
		expect(doc.blocks[1]).toEqual({
			kind: 'data',
			lang: 'json',
			value: { id: 946, by: 'customer' }
		});
		expect(doc.blocks[3]).toEqual({
			kind: 'data',
			lang: 'csv',
			value: [{ id: 946, 'Unit price': 1274.5 }],
			table: true,
			comments: {
				'$[]["Unit price"]': { label: 'Unit price', sourceDecimals: 2 }
			}
		});
		const html = markdownDocHtml(doc);
		expect(html.blocks[1]).toBeUndefined();
		expect(html.blocks[2]).toContain('As a row:');
		// A CSV keeps its heading written for readers, and its decimals, as a CSV file does.
		expect(
			parseResponse(`\`\`\`csv\nid,"Unit price"\n946,1274.50\n\`\`\`\n`, 'a.md')
				.comments
		).toMatchObject({
			'$.blocks[0].value[]["Unit price"]': {
				label: 'Unit price',
				sourceDecimals: 2
			}
		});
	});

	it('reads a block of any language the viewer reads a file of as that file would read', () => {
		const block = (lang: string, text: string) =>
			parseMarkdown(`\`\`\`${lang}\n${text}\n\`\`\`\n`).blocks[0];
		expect(block('yaml', 'name: web\nreplicas: 3')).toMatchObject({
			kind: 'data',
			lang: 'yaml',
			value: { name: 'web', replicas: 3 }
		});
		expect(
			block('xml', '<feed><entry><id>1</id></entry></feed>')
		).toMatchObject({
			kind: 'data',
			value: { feed: { entry: { id: 1 } } }
		});
		expect(
			block(
				'jsonl',
				'{"level":"info","msg":"up"}\n{"level":"warn","msg":"slow"}'
			)
		).toMatchObject({ kind: 'data', value: [{ msg: 'up' }, { msg: 'slow' }] });
		expect(block('tsv', 'a\tb\n1\t2')).toMatchObject({
			kind: 'data',
			table: true,
			value: [{ a: 1, b: 2 }]
		});
		// Markdown inside markdown, a YAML scalar and XML that doesn't parse stay code.
		expect(block('md', '# Title\n\nText')?.kind).toBe('text');
		expect(block('yaml', 'just a sentence')?.kind).toBe('text');
		expect(block('xml', '<open>')?.kind).toBe('text');
		// A YAML comment notes its key, as in a YAML file, under the block.
		expect(
			parseResponse(
				'```yaml\n# How many copies run\nreplicas: 3\n```\n',
				'a.md'
			).comments
		).toMatchObject({
			'$.blocks[0].value.replicas': { description: 'How many copies run' }
		});
	});

	it('leaves code as code: other languages, blocks that don’t read as their language, a lone value, a block inside a list', () => {
		const doc = parseMarkdown(
			'```js\nlet a = {"x": 1}\n```\n\n```json\n{"cut": "There was no man\n```\n\n```json\n42\n```\n\n- item\n\n  ```json\n  {"x": 1}\n  ```\n'
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text']);
	});

	it('reads the block as its fence encloses it: indented, a longer fence, no closing fence at the end', () => {
		const doc = parseMarkdown(
			'  ````jsonc\n  {\n    // a comment\n    "a": "```"\n  }\n  ````\n\n```csv\na,b\n1,2'
		);
		expect(doc.blocks).toMatchObject([
			{
				kind: 'data',
				lang: 'jsonc',
				value: { a: '```' }
			},
			{
				kind: 'data',
				lang: 'csv',
				value: [{ a: 1, b: 2 }]
			}
		]);
	});

	it('decodes a block of base64 alone, in a fence naming no language of its own, when it holds JSON or CSV', () => {
		const csv = btoa('id,fact\n946,"{""quote"":""There was no man');
		// Wrapped as base64 encoders wrap it.
		const wrapped = csv.replace(/.{20}/g, '$&\n');
		const json = btoa('{"id": 946}');
		const doc = parseMarkdown(
			`\`\`\`text\n${wrapped}\n\`\`\`\n\n\`\`\`\n${json}\n\`\`\`\n`
		);
		expect(doc.blocks).toMatchObject([
			{
				kind: 'data',
				lang: 'csv',
				decoded: 'base64',
				value: [{ id: 946, fact: '{"quote":"There was no man' }]
			},
			{
				kind: 'data',
				lang: 'json',
				decoded: 'base64',
				value: { id: 946 }
			}
		]);
	});

	it('decodes base64 an export cut off at a length limit, as far as it goes, a split character dropped', () => {
		const whole = btoa(
			'id,fact\n926,"{""by"":""support""}"\n946,"{""by"":""customer"",""quote"":""There was no manual in the box.""}"\n'
		);
		// Cut at an odd length, as a column's limit falls anywhere.
		const cut = whole.slice(0, 85);
		const doc = parseMarkdown(`\`\`\`text\n${cut}\n\`\`\`\n`);
		expect(doc.blocks).toMatchObject([
			{
				kind: 'data',
				lang: 'csv',
				decoded: 'base64',
				value: [
					{ id: 926, fact: '{"by":"support"}' },
					{
						id: 946,
						// Unescaped as far as the cut: the row stops inside its quoted cell.
						fact: '{"by":"customer","'
					}
				]
			}
		]);
		// Binary cut short isn't text: it stays code.
		const binary = btoa(
			String.fromCharCode(...Array.from({ length: 60 }, (_, i) => i))
		);
		expect(
			parseMarkdown(`\`\`\`text\n${binary.slice(0, 41)}\n\`\`\`\n`).blocks.map(
				(b) => b.kind
			)
		).toEqual(['text']);
	});

	it('leaves base64 that decodes to plain text as code, and base64 in a fence naming another language', () => {
		const doc = parseMarkdown(
			`\`\`\`text\n${btoa('just a sentence, nothing more')}\n\`\`\`\n\n\`\`\`js\n${btoa('{"id": 946}')}\n\`\`\`\n`
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text']);
	});

	it('is chosen by the file’s name only, never guessed from text', () => {
		expect(parseResponse(DOC, 'notes.md').value).toBeInstanceOf(MarkdownDoc);
		// Without the name it's text that isn't data, not markdown guessed at.
		expect(() =>
			parseResponse('# Title\n\nSome *text*', 'notes.json')
		).toThrow();
		expect(parseResponse('# Title\n\nSome *text*').value).toBe(
			'# Title\n\nSome *text*'
		);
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

describe('fenceOpening', () => {
	it('reads a fence’s language, its block’s name, and whether the block is data', () => {
		expect(fenceOpening('```csv #sales')).toEqual({
			lang: 'csv',
			name: 'sales',
			data: true
		});
		expect(fenceOpening('~~~ JSON {#by-month}')).toEqual({
			lang: 'JSON',
			name: 'by-month',
			data: true
		});
		expect(fenceOpening('```sql')).toEqual({ lang: 'sql', data: false });
		expect(fenceOpening('```md #notes')).toMatchObject({ data: false });
		expect(fenceOpening('Some text')).toBeUndefined();
	});

	it('names a fence’s block: over its name, after the language, or the name taken off', () => {
		expect(fenceNamed('```csv #sales', 'orders')).toBe('```csv #orders');
		expect(fenceNamed('```csv', 'sales')).toBe('```csv #sales');
		expect(fenceNamed('```json {#sales .wide}', 'by-month')).toBe(
			'```json {#by-month .wide}'
		);
		expect(fenceNamed('```csv #sales', '')).toBe('```csv');
		expect(fenceNamed('```csv', 'two words')).toBeUndefined();
		expect(fenceNamed('Some text', 'sales')).toBeUndefined();
	});
});

describe('soleFence', () => {
	it('reads a text that is one fenced block: its language and its code, between the fences', () => {
		expect(soleFence('```mermaid\nflowchart LR\n  A --> B\n```')).toEqual({
			lang: 'mermaid',
			code: 'flowchart LR\n  A --> B'
		});
		expect(soleFence('~~~~math\nx^2\n~~~~\n')).toEqual({
			lang: 'math',
			code: 'x^2'
		});
	});

	it('reads a block not yet closed to its end, and an empty one as empty', () => {
		expect(soleFence('```mermaid\ngraph TD\n  A')).toEqual({
			lang: 'mermaid',
			code: 'graph TD\n  A'
		});
		expect(soleFence('```mermaid\n```')).toEqual({
			lang: 'mermaid',
			code: ''
		});
	});

	it('reads nothing from text with more than the block, or no block', () => {
		expect(soleFence('```mermaid\nA\n```\n\nMore text')).toBeUndefined();
		expect(soleFence('```a\nA\n```\n```b\nB\n```')).toBeUndefined();
		expect(soleFence('Some text')).toBeUndefined();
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

	it('keeps bare addresses, struck-out text and task boxes, and drops footnote markers', () => {
		expect(
			glimpse(
				'- [x] ~~Mail~~ support@example.com\n- [ ] Read www.example.com, then sign.[^1]\n\n[^1]: Later.'
			)
		).toBe(
			'• ☑ Mail support@example.com\n• ☐ Read www.example.com, then sign.\nLater.'
		);
	});
});

describe('markdownHtml', () => {
	const md =
		'![Logo](https://cdn.example.com/logo.png "Our logo") ![](//cdn.example.com/x.png) ![beside](img/a.png)';

	it('moves headings deeper by headingShift, h6 the deepest, code left as written', () => {
		const html = markdownHtml('# A\n\n#### B\n\n```html\n<h1>x</h1>\n```', {
			headingShift: 3
		});
		expect(html).toContain('<h4>A</h4>');
		expect(html).toContain('<h6>B</h6>');
		expect(html).not.toMatch(/<h\d>x</);
	});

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

	it('reads GFM: struck-out text, task lists, bare links, footnotes with ids of the caller’s', () => {
		const html = markdownHtml(
			'~~Friday~~ ~Monday~\n\n- [x] Done\n- [ ] Not yet\n\nAt www.example.com, noted.[^n]\n\n[^n]: A note.',
			{
				idPrefix: 'p1-',
				footnotes: { label: 'Notes' },
				tasks: { done: 'Hotovo', open: 'Nehotovo' }
			}
		);
		expect(html).toContain('<del>Friday</del> <del>Monday</del>');
		expect(html).toContain(
			'<input type="checkbox" disabled="" checked="" aria-label="Hotovo" />'
		);
		expect(html).toContain(
			'<input type="checkbox" disabled="" aria-label="Nehotovo" />'
		);
		expect(html).toContain(
			'<a href="http://www.example.com">www.example.com</a>'
		);
		expect(html).toContain('href="#p1-fn-n"');
		expect(html).toContain('<li id="p1-fn-n">');
		expect(html).toContain('id="p1-footnote-label" class="sr-only">Notes<');
		expect(html).toContain('aria-describedby="p1-footnote-label"');
		expect(html).not.toContain('"footnote-label"');
	});

	it('shows it when the reader turned web images on, telling its site nothing of the page', () => {
		expect(markdownHtml(md, { webImages: () => true })).toContain(
			'<img src="https://cdn.example.com/logo.png" alt="Logo" title="Our logo" referrerpolicy="no-referrer" loading="lazy" />'
		);
	});
});
