import { describe, expect, it } from 'vitest';
import { install, uninstall } from '../../plugins';
import { filesBelow } from '../../input/files-below';
import {
	markdownDocHtml,
	markdownSearchShape,
	parseMarkdown
} from '../markdown';
import {
	embedOptions,
	embedsMarkdown,
	embedsReadable,
	embedTarget
} from './markdown-embeds';
import { placeBlockOptions } from './markdown-options';
import { parseAui, pathPattern } from '../aui';
import { searchValues } from '../value-search';

/** Lists the embeds a text reads as. */
const embedsIn = (text: string) =>
	parseMarkdown(text).blocks.filter((b) => b.kind === 'embed');

describe('markdown embeds', () => {
	it('reads a link alone in its paragraph, titled embed, as the file it shows, the text around it kept', () => {
		const doc = parseMarkdown(
			['# Report', '', '[Timings](timings.csv "embed")', '', 'After.'].join(
				'\n'
			)
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'embed', 'text']);
		expect(doc.blocks[1]).toEqual({
			kind: 'embed',
			path: 'timings.csv',
			href: 'timings.csv',
			caption: 'Timings',
			name: 'timings'
		});
		const html = markdownDocHtml(doc).blocks;
		expect(html[0]).toContain('<h1>Report</h1>');
		expect(html[2]).toContain('<p>After.</p>');
		expect(html.join('')).not.toContain('timings.csv');
	});

	it('takes any title quote CommonMark has, a path in a folder, an address in brackets, escapes decoded', () => {
		expect(
			embedsIn(
				[
					"[A](data/a.json 'embed')",
					'',
					'[B](<my data/b.yaml> (embed))',
					'',
					'[C](./c%20d.ndjson "embed")'
				].join('\n')
			).map((b) => b.path)
		).toEqual(['data/a.json', 'my data/b.yaml', 'c d.ndjson']);
	});

	it('reads a reference link by its definition, written above or below it, in each form', () => {
		const embeds = embedsIn(
			[
				'[t]: timings.csv "embed"',
				'',
				'[Timings][t]',
				'',
				'[t][]',
				'',
				'[T]',
				'',
				'[Orders][o]',
				'',
				'[o]: orders.json "embed"',
				'[x]: other.json "not embed"'
			].join('\n')
		);
		expect(embeds.map((b) => [b.caption, b.path])).toEqual([
			['Timings', 'timings.csv'],
			['t', 'timings.csv'],
			['T', 'timings.csv'],
			['Orders', 'orders.json']
		]);
	});

	it('keeps the reference definitions in the text, so other links still reach them', () => {
		const doc = parseMarkdown(
			[
				'[t]: timings.csv "embed"',
				'',
				'[Timings][t]',
				'',
				'See [the timings][t].'
			].join('\n')
		);
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'embed', 'text']);
		expect(markdownDocHtml(doc).blocks[2]).toContain(
			'<a href="timings.csv" title="embed">the timings</a>'
		);
	});

	it('shows the link text as it reads, its markup dropped', () => {
		expect(embedsIn('[**Timings** of `build`](t.csv "embed")')[0].caption).toBe(
			'Timings of build'
		);
	});

	it('leaves a link a link inside a sentence, a list item, a quote or a table cell', () => {
		for (const text of [
			'See [Timings](t.csv "embed") here.',
			'[Timings](t.csv "embed") and more.',
			'- [Timings](t.csv "embed")',
			'> [Timings](t.csv "embed")',
			'| a |\n| - |\n| [Timings](t.csv "embed") |',
			'[A](a.csv "embed") [B](b.csv "embed")',
			'<details>\n\n[Timings](t.csv "embed")\n\n</details>'
		])
			expect(embedsIn(text), text).toEqual([]);
	});

	it('leaves a link a link with any other title, or none', () => {
		for (const text of [
			'[Timings](t.csv)',
			'[Timings](t.csv "Embed")',
			'[Timings](t.csv "embed it")',
			'[Timings](t.csv " embed")',
			'[Timings][t]\n\n[t]: t.csv',
			'![Timings](t.csv "embed")'
		])
			expect(embedsIn(text), text).toEqual([]);
	});

	it('reads only a file beside the document or below it, of a kind the viewer reads by its name', () => {
		for (const href of [
			'https://example.com/t.csv',
			'//example.com/t.csv',
			'/t.csv',
			'../t.csv',
			'data/../../t.csv',
			'file:///c:/t.csv',
			'image.png',
			'notes.txt',
			'C:\\data\\t.csv'
		])
			expect(embedTarget(href), href).toBeUndefined();
		expect(embedTarget('data/t.csv?v=2#top')).toEqual({
			path: 'data/t.csv',
			name: 't'
		});
		expect(embedsIn('[Example](https://example.com/t.csv "embed")')).toEqual(
			[]
		);
	});

	it('embeds a plugin’s file of a kind that embeds, by its name, and lists it below a folder', async () => {
		install({
			name: 'tallies',
			files: [
				{
					extensions: ['.tally'],
					mime: 'application/octet-stream',
					embeds: true,
					document: () => ({})
				},
				{
					extensions: ['.deck'],
					mime: 'application/octet-stream',
					document: () => ({})
				}
			]
		});
		try {
			expect(embedsReadable({ path: 'counts/t.tally' })).toBe(true);
			expect(embedsReadable({ path: 'slides.deck' })).toBe(false);
			// Obsidian's ![[t.tally]] and `/embed` in the editor follow the same rule.
			expect(embedTarget('t.tally')).toEqual({ path: 't.tally', name: 't' });
			expect(embedTarget('slides.deck')).toBeUndefined();
			expect(
				await filesBelow('', (p) =>
					Promise.resolve(
						p === '' ? ['t.tally', 'slides.deck', 'a.csv'] : undefined
					)
				)
			).toEqual(['a.csv', 't.tally']);
		} finally {
			uninstall('tallies');
		}
	});

	it('reads a link titled embed to a file of another kind, without its plugin, as an embed the viewer can’t read, for it to say so', () => {
		for (const path of ['trips.parquet', 'budget.xlsx']) {
			const [embed] = embedsIn(`[Trips](${path} "embed")`);
			expect(embed).toMatchObject({ kind: 'embed', path });
			expect(embedsReadable(embed)).toBe(false);
		}
		expect(embedsReadable({ path: 't.csv' })).toBe(true);
	});

	it('tells a markdown file from data', () => {
		expect(embedsMarkdown({ path: 'notes/part.md' })).toBe(true);
		expect(embedsMarkdown({ path: 'part.MARKDOWN' })).toBe(true);
		expect(embedsMarkdown({ path: 'part.yaml' })).toBe(false);
	});

	it('is searched by its caption, and by what its file holds once that is read', () => {
		const doc = parseMarkdown('[Timings](timings.csv "embed")');
		const found = (text: string, value?: unknown) =>
			searchValues(
				markdownSearchShape(doc, value ? new Map([[0, { value }]]) : undefined),
				{ text, keys: true }
			).hits.map((h) => pathPattern(h.path));
		expect(found('timings')).toEqual(['$.blocks[0].caption']);
		expect(found('3400')).toEqual([]);
		const rows = [{ step: 'test', ms: 3400 }];
		expect(found('3400', rows)).toEqual(['$.blocks[0].value[0].ms']);
		expect(found('step', rows)).toEqual(['$.blocks[0].value[0].step']);
		// Its own structure is no field to find, whichever file it is in.
		expect(found('value', rows)).toEqual([]);
	});

	it('is searched part by part where its file is markdown, whose own embeds stay links', () => {
		const doc = parseMarkdown('[Part](part.md "embed")');
		const part = parseMarkdown(
			'---\nowner: Ada\n---\n\n# Costs\n\nIn Vienna.\n\n| city | n |\n|---|---|\n| Vienna | 2 |\n\n[Vienna](v.csv "embed")\n'
		);
		const found = (text: string) =>
			searchValues(markdownSearchShape(doc, new Map([[0, { value: part }]])), {
				text,
				keys: true
			}).hits.map((h) => pathPattern(h.path));
		expect(found('vienna')).toEqual([
			'$.blocks[0].value.blocks[0].text[1]',
			'$.blocks[0].value.blocks[1].rows[0].city',
			'$.blocks[0].value.blocks[2].caption'
		]);
		expect(found('ada')).toEqual(['$.blocks[0].value.frontMatter.owner']);
		// How markdown is kept is no field.
		expect(found('blocks')).toEqual([]);
		expect(found('rows')).toEqual([]);
	});
});

describe('embed options', () => {
	const doc = parseMarkdown(
		[
			'## Speed',
			'',
			'[Timings](timings.csv "embed")',
			'',
			'[Again](other/timings.json "embed")'
		].join('\n')
	);

	it('reaches an embed by its file’s name, the first of a name taking it, or by the heading above it', () => {
		const opts = (text: string) =>
			Object.keys(placeBlockOptions(parseAui(text).auiOptions, doc));
		expect(
			opts('{ "$.blocks.timings[].ms": { "format": "duration" } }')
		).toEqual(['$.blocks[1].value[].ms']);
		expect(opts('{ "$.blocks[\\"#speed\\"]": { "label": "x" } }')).toEqual([
			'$.blocks[1].value'
		]);
		expect(opts('{ "$.blocks[2].value": { "label": "x" } }')).toEqual([
			'$.blocks[2].value'
		]);
	});

	it('moves the embedded file’s own options under its place, a bare field name to each field of that name', () => {
		const value = [{ ms: 1, step: 'build' }];
		expect(
			embedOptions(
				{
					$: { heading: 'Timings' },
					'$[].ms': { format: 'duration' },
					step: { label: 'Step' }
				},
				['blocks', 3, 'value'],
				value
			)
		).toEqual({
			'$.blocks[3].value': { heading: 'Timings' },
			'$.blocks[3].value[].ms': { format: 'duration' },
			'$.blocks[3].value[].step': { label: 'Step' }
		});
		expect(embedOptions(undefined, ['blocks', 0, 'value'], value)).toEqual({});
	});
});
