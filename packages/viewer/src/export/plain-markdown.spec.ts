import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { exportHtml } from './page-testing';
import { type PageOptions } from './page';
import { plainCopyIn } from './masked-testing';

const encoder = new TextEncoder();

/** Exports a markdown text beside `files`, and gives its plain copy. */
const plain = async (
	text: string,
	files: Record<string, string> = {},
	auiOptions = {}
) => {
	const folder: PageOptions['folder'] = {
		files: Object.keys(files),
		read: (path) => Promise.resolve(encoder.encode(files[path]))
	};
	return plainCopyIn(
		await exportHtml(
			{ js: '', css: '' },
			{
				read: {},
				title: 't',
				value: parseMarkdown(text),
				auiOptions,
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en'
			},
			{ folder }
		)
	);
};

describe('the plain copy of a markdown file', () => {
	it('holds its text, tables, data and front matter, in order', async () => {
		const html = await plain(
			'---\nauthor: Ann\n---\n\n# Sales\n\nIt **grew**.\n\n|a|b|\n|-|-|\n|1|2|\n\n```json\n{ "city": "Brno" }\n```\n\n- [x] Done it\n'
		);
		const order = [
			'<dd>Ann</dd>',
			'>Sales</h1>',
			'<strong>grew</strong>',
			'<td class="n">1</td>',
			'<dd>Brno</dd>',
			'type="checkbox"'
		].map((part) => html.indexOf(part));
		expect(order).not.toContain(-1);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});

	it('says what breaks front matter that isn’t YAML, over its text', async () => {
		const html = await plain('---\na: b: c\n---\n\n# Sales\n');
		expect(html).toMatch(/at line 2, column 4[^]*a: b: c[^]*Sales<\/h1>/);
		expect(html.match(/<h\d/g)).toHaveLength(1);
	});

	it('leads to a heading that has a footnote, and tells a heading named as one apart', async () => {
		const html = await plain(
			'[TOC]\n\n[See](#results)\n\n## Results[^n]\n\n## fn-n\n\n[^n]: Note.\n'
		);
		const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(ids.length);
		const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
		expect(links.filter((to) => !ids.includes(to))).toEqual([]);
		expect(links.filter((to) => to === 'plain-results')).toHaveLength(2);
		// The way back shows an arrow alone.
		expect(html).toMatch(/<a aria-label="[^"]+" href="#[^"]+">↩/);
	});

	it('leads its links to headings, footnotes and contents', async () => {
		const html = await plain(
			'[[_TOC_]]\n\n# Top\n\nSee [the end](#the-end) and a note[^1].\n\n## The end\n\n### More\n\n[^1]: Noted.\n'
		);
		const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
		const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
		expect(links.length).toBeGreaterThanOrEqual(4);
		for (const to of links) expect(ids).toContain(to);
	});

	it('names pictures and drawings, and what they are of', async () => {
		const html = await plain(
			'![The store](img/store.png)\n\n```mermaid\nflowchart LR\n A-->B\n```\n'
		);
		expect(html).toContain('Picture: The store (img/store.png)');
		expect(html).toContain('Mermaid diagram · drawn in the full page');
		expect(html).toContain('A--&gt;B');
		expect(html).not.toContain('<img');
	});

	it('holds the files it embeds, with their own options, and says which are missing', async () => {
		const html = await plain(
			'## Data\n\n[Orders](orders.csv "embed")\n\n[Notes](notes.md "embed")\n\n[Gone](gone.csv "embed")\n',
			{
				'orders.csv': 'id,total\n1,20\n',
				'orders.aui.json': '{ "total": { "label": "Paid" } }',
				'notes.md': '# Notes\n\nInside.\n'
			}
		);
		expect(html).toContain('>Paid</th>');
		expect(html).toMatch(/<h3[^>]*>Notes<\/h3>/);
		expect(html).toContain(t('value.markdownEmbedMissing', { name: 'Gone' }));
	});

	it('holds an embedded file as opened alone, by the aui.json of its folder', async () => {
		const html = await plain('[T](d/t.csv "embed")\n', {
			'd/t.csv': 'load,a|b,n/a\nparse,c,7\n',
			'd/aui.json':
				'{ "$": { "files": [{ "$": { "match": "t.csv", "header": false }, "column 3": { "label": "Took" } }] } }'
		});
		expect(html).toContain('>Took</th>');
		expect(html).toContain('<td>load</td>');
	});

	it('says how many values of an embedded file break its schema', async () => {
		const text = '[Orders](orders.csv "embed")\n';
		const files = { 'orders.csv': 'id,total\n1,20\n' };
		const schema = {
			'orders.schema.json': '{"items":{"properties":{"total":{"maximum":1}}}}'
		};
		const breaks = t('structure.breaks', { count: 1, n: '1' });
		expect(await plain(text, files)).not.toContain(breaks);
		const counted = await plain(text, { ...files, ...schema });
		expect(counted).toContain(breaks);
		expect(counted).not.toContain('JSON Schema');
		// A value the document masks may be the one: no number then.
		const masked = await plain(
			text,
			{ ...files, ...schema },
			{ total: { mask: 'redact' } }
		);
		expect(masked).not.toContain(breaks);
		expect(masked).toContain('JSON Schema');
	});

	it('says which schema an embedded file names and the page lacks, unless a mask hides it', async () => {
		const text = '[Order](order.json "embed")\n';
		const files = {
			'order.json': '{ "$schema": "https://example.com/s.json", "total": 5 }'
		};
		expect(await plain(text, files)).toContain(
			'Not checked: the schema is at https://example.com/s.json'
		);
		const masked = await plain(text, {
			...files,
			'order.aui.json': '{ "$.$schema": { "mask": "redact" } }'
		});
		expect(masked).toContain('Not checked');
		expect(masked).not.toContain('example.com');
	});

	it('holds only the mask in a file it embeds', async () => {
		const html = await plain('[People](people.csv "embed")\n', {
			'people.csv': 'name,mail\nAnn,ann@example.com\n',
			'people.aui.json': '{ "mail": { "mask": "redact" } }'
		});
		expect(html).toContain('<td>Ann</td>');
		expect(html).toContain('•');
		expect(html).not.toContain('ann@');
	});

	it('lets nothing in the text run, load or end the copy', async () => {
		const out = '</div></body></style><img src=x onerror=alert(1)>';
		const html = await plain(
			`# ${out}\n\n[a](https://example.com "${out}") ![${out}](x.png "${out}") [b](javascript:alert(1)) [c](other.md)\n\n<p title="${out}">\n\n\`\`\`js\n${out}\n\`\`\`\n\nThe end.\n`
		);
		expect(html).toContain('The end.');
		expect(html).not.toMatch(/<img|<[^>]*\ssrc=|href="(?!https:|#)/);
	});

	it('ends a long text at a paragraph, and says that more follows', async () => {
		const html = await plain(
			`${'A sentence of the text. '.repeat(10)}\n\n`.repeat(2000)
		);
		expect(html.length).toBeGreaterThan(100_000);
		expect(html.length).toBeLessThan(205_000);
		expect(html).toContain(t('plain.rest'));
	});
});
