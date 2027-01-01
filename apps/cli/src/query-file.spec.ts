import { writeFileSync } from 'node:fs';
import { tableXlsx } from '@arbitrary-ui/spreadsheets/infer/xlsx-build';
import '@arbitrary-ui/shipped/install-core';
import { describe, expect, it } from 'vitest';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { type ReadOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { searchFile, selectFile, type SearchOptions } from './query-file';

/** Lists what a query selects. */
const selected = async (...a: Parameters<typeof selectFile>) =>
	(await selectFile(...a)).matches;

const folder = new TempFolder();
const write = (files: Record<string, string>) => folder.write(files);
const o = options<ReadOptions>;
const s = (more: Partial<SearchOptions> = {}) =>
	options<SearchOptions>({ max: 1000, ...more });

const SHOP = `{
	"orders": [
		{ "id": 1, "customer": "Jana Nováková", "total": 120 },
		{ "id": 2, "customer": "Petr Novák", "total": 80, "email": "petr@example.com" }
	]
}`;

const LOG = `# Query log

## 09:15 · rides per day

| day | rides |
|---|---|
| 2026-10-30 | 1124 |
| 2026-10-29 | 3012 |

## 09:18 · stations

Station Nové sady has no front light.
`;

describe('selectFile', () => {
	it('prints each match’s path as shown in the app, the line it is on and its value', async () => {
		const path = write({ 'shop.json': SHOP });
		expect(await selected(path, '$.orders[?@.total > 100]', o())).toEqual([
			{
				path: '$.orders[0]',
				line: 3,
				value: {
					id: 1,
					customer: 'Jana Nováková',
					total: 120
				}
			}
		]);
		expect(await selected(path, '$..total', o())).toEqual([
			{
				path: '$.orders[0].total',
				line: 3,
				value: 120
			},
			{
				path: '$.orders[1].total',
				line: 4,
				value: 80
			}
		]);
	});

	it('keeps masked what the options mask, as the page carries it', async () => {
		const path = write({
			'shop.json': SHOP,
			'shop.aui.json': '{ "email": { "mask": "redact" } }'
		});
		const [m] = await selected(path, '$.orders[1]', o());
		expect(m.value).toMatchObject({ email: REDACTED });
		const [bare] = await selected(path, '$..email', o({ sidecars: false }));
		expect(bare.value).toBe('petr@example.com');
	});

	it('selects in a markdown file by the parts the app walks: its blocks and their tables’ rows', async () => {
		const path = write({ 'query-log.md': LOG });
		expect(await selected(path, '$.blocks[*].rows[*].rides', o())).toEqual([
			{
				path: '$.blocks[1].rows[0].rides',
				line: 7,
				section: '09:15 · rides per day',
				value: 1124
			},
			{
				path: '$.blocks[1].rows[1].rides',
				line: 8,
				section: '09:15 · rides per day',
				value: 3012
			}
		]);
	});

	it('says a valid query went deeper than it can search, not that it is invalid', async () => {
		const deep = `${'{"a":'.repeat(120)}{"x":1}${'}'.repeat(120)}`;
		const path = write({ 'deep.json': deep });
		await expect(selected(path, '$..x', o())).rejects.toThrow(
			/^select: \$\.\.x goes more than \d+ levels deep into deep\.json, further than a query can search\./
		);
	});

	it('names no section above the first heading', async () => {
		const path = write({ 'query-log.md': `Before.\n\n${LOG}` });
		const [before] = await selected(path, '$.blocks[0].text', o());
		expect(before).not.toHaveProperty('section');
	});

	it('refuses a query that finds nothing, one that isn’t JSONPath, and a file cut short', async () => {
		const path = write({ 'shop.json': SHOP });
		await expect(selected(path, '$.products', o())).rejects.toThrow(
			'select: nothing in shop.json matches $.products.'
		);
		await expect(selected(path, '$.orders[', o())).rejects.toThrow(
			'select: unexpected end of query\n$.orders[\n         ^'
		);
		const cut = write({ 'cut.json': SHOP.slice(0, 80) });
		await expect(selected(cut, '$..id', o())).rejects.toThrow(
			/^cut\.json: couldn't read it\. /
		);
	});

	it('runs a query on the values as masked: a filter compares the mask’s text', async () => {
		const path = write({
			'shop.json': SHOP,
			'shop.aui.json': '{ "email": { "mask": "redact" } }'
		});
		const real = "$.orders[?@.email=='petr@example.com']";
		await expect(selected(path, real, o())).rejects.toThrow(
			'select: nothing in shop.json matches'
		);
		await expect(
			searchFile(path, { text: 'Petr' }, s({ select: real }))
		).rejects.toThrow('--select: nothing in shop.json matches');
		expect(
			await selected(path, `$.orders[?@.email=='${REDACTED}']`, o())
		).toEqual([
			expect.objectContaining({
				path: '$.orders[1]',
				value: expect.objectContaining({ email: REDACTED })
			})
		]);
		expect(await selected(path, '$.orders[1].email', o())).toEqual([
			expect.objectContaining({ value: REDACTED })
		]);
	});

	it('masks a markdown file by its blocks’ names, and a table’s links with their cells', async () => {
		const path = write({
			'team.md': [
				'```json #people',
				'[{ "name": "Ann", "email": "ann@example.com" }]',
				'```',
				'',
				'| email |',
				'| --- |',
				'| [bo@example.com](mailto:bo@example.com) |',
				''
			].join('\n'),
			'team.aui.json':
				'{ "$.blocks.people[].email": { "mask": "redact" }, "$.blocks[1].rows[].email": { "mask": "redact" } }'
		});
		const blocks = await selected(path, '$.blocks[*]', o());
		expect(blocks[0].value).toMatchObject({
			value: [{ name: 'Ann', email: REDACTED }]
		});
		expect(JSON.stringify(blocks)).not.toMatch(/ann@|bo@/);
		const { found, masks } = await searchFile(
			path,
			{ text: 'example.com' },
			s()
		);
		expect(found).toEqual([]);
		expect(masks).toBe(true);
	});
});

describe('searchFile', () => {
	it('finds a cell of a workbook by what its format shows', async () => {
		const path = write({ 'book.txt': '' }).replace(/book\.txt$/, 'book.xlsx');
		writeFileSync(
			path,
			tableXlsx([
				{
					name: 'S',
					columns: [
						{ heading: 'Rate', format: '0.0%' },
						{ heading: 'Costs', format: '#,##0" bps"' }
					],
					rows: [
						[0.067, 1200],
						[0.5, 7]
					]
				}
			])
		);
		for (const [text, at] of [
			['6.7%', '$.S[0].Rate'],
			['1,200 bps', '$.S[0].Costs']
		]) {
			const { found } = await searchFile(path, { text }, s());
			expect(found.map((f) => f.path)).toEqual([at]);
		}
	});

	it('matches keys and values as the app’s search does: every word, case and accents aside', async () => {
		const path = write({ 'shop.json': SHOP });
		const { found, total, masks } = await searchFile(
			path,
			{ text: 'novak' },
			s()
		);
		expect(total).toBe(2);
		expect(masks).toBe(false);
		expect(found).toEqual([
			{
				path: '$.orders[0].customer',
				line: 3,
				text: 'Jana Nováková',
				ranges: [[5, 10]]
			},
			{
				path: '$.orders[1].customer',
				line: 4,
				text: 'Petr Novák',
				ranges: [[5, 10]]
			}
		]);
		const keys = await searchFile(path, { text: 'EMAIL', keys: true }, s());
		expect(keys.found).toEqual([
			{
				path: '$.orders[1].email',
				line: 4,
				key: true,
				count: 1,
				text: 'email',
				ranges: [[0, 5]]
			}
		]);
	});

	it('finds a value by what the page shows of it, and says so', async () => {
		const path = write({
			'orders.json':
				'[{"status":"P","total":1234.5,"currency":"EUR"},{"status":"R","total":2}]',
			'orders.aui.json': '{"status":{"values":{"P":"Paid","R":"Refunded"}}}'
		});
		const format = { locale: 'en-US', timeZone: 'UTC' };
		const find = async (text: string) =>
			(await searchFile(path, { text, keys: true }, s({ format }))).found;
		expect(await find('paid')).toEqual([
			{
				path: '$[0].status',
				line: 1,
				shown: true,
				text: 'Paid',
				ranges: [[0, 4]]
			}
		]);
		expect(await find('1,234')).toEqual([
			expect.objectContaining({ path: '$[0].total', text: '€1,234.50' })
		]);
		// As written: nothing says it is only shown so.
		expect((await find('1234.5'))[0]).not.toHaveProperty('shown');
	});

	it('reads a regular expression as written, and refuses one that isn’t', async () => {
		const path = write({ 'shop.json': SHOP });
		const r = await searchFile(path, { text: '^Petr', regex: true }, s());
		expect(r.found.map((f) => f.path)).toEqual(['$.orders[1].customer']);
		expect(
			(await searchFile(path, { text: '^jana', regex: true }, s())).total
		).toBe(0);
		await expect(
			searchFile(path, { text: '(', regex: true }, s())
		).rejects.toThrow(SyntaxError);
	});

	it('lists the first --max and counts them all', async () => {
		const path = write({ 'shop.json': SHOP });
		const r = await searchFile(path, { text: 'o' }, s({ max: 1 }));
		expect(r.found).toHaveLength(1);
		expect(r.total).toBeGreaterThan(1);
	});

	it('searches within a selection, each match by its path in the file', async () => {
		const path = write({ 'shop.json': SHOP });
		const r = await searchFile(
			path,
			{ text: 'nov' },
			s({ select: '$.orders[1]' })
		);
		expect(r.found.map((f) => f.path)).toEqual(['$.orders[1].customer']);
	});

	it('finds text and table cells in a markdown file, on the lines they’re on', async () => {
		const path = write({ 'query-log.md': LOG });
		const cells = await searchFile(path, { text: '3012' }, s());
		expect(cells.found).toEqual([
			expect.objectContaining({
				path: '$.blocks[1].rows[1].rides',
				line: 8,
				section: '09:15 · rides per day'
			})
		]);
		// The block after the table holds the next section: the match is named by where it lies.
		const text = await searchFile(path, { text: 'front light' }, s());
		expect(text.found).toEqual([
			expect.objectContaining({
				path: '$.blocks[2].text',
				line: 12,
				section: '09:18 · stations'
			})
		]);
		// The path a search prints selects the same part.
		const [same] = await selected(path, text.found[0].path, o());
		expect(same.value).toContain('front light');
	});

	it('numbers a log’s lines past a progress bar, which a bare carriage return redraws', async () => {
		const path = write({
			'build.log':
				'2026-10-27 10:00:00 INFO start\n10%\r90%\rdone\n2026-10-27 10:00:09 INFO end\n'
		});
		expect(await selected(path, '$[1]', o())).toMatchObject([{ line: 5 }]);
		const { found } = await searchFile(path, { text: 'done' }, s());
		expect(found).toMatchObject([{ path: '$[0].message', line: 4 }]);
	});

	describe('in a markdown file that embeds others', () => {
		const REPORT = {
			'report.md':
				'# Report\n\n## Timings\n\n[Steps](data/steps.csv "embed")\n\n[Part](part.md "embed")\n\n[Gone](gone.csv "embed")\n',
			'data/steps.csv': 'step,state,who\nbuild,P,ada@x.cz\ntest,F,bob@x.cz\n',
			'data/steps.aui.json':
				'{ "state": { "values": { "F": "Failed" } }, "who": { "mask": "redact" } }',
			'part.md':
				'# Part\n\n## Costs\n\nLamps from Vienna.\n\n[Inner steps](data/steps.csv "embed")\n'
		};
		const search = (text: string, more: object = {}, so = s()) =>
			searchFile(write(REPORT), { text, ...more }, so);

		it('finds what an embedded file holds, naming the file and the place in it', async () => {
			const { found, total, warnings } = await search('failed');
			expect(total).toBe(1);
			expect(found).toEqual([
				expect.objectContaining({
					path: '$.blocks[1].value[1].state',
					line: 5,
					section: 'Timings',
					shown: true,
					text: 'Failed',
					embed: { file: 'data/steps.csv', path: '$[1].state', line: 3 }
				})
			]);
			expect(warnings).toEqual([
				'Embedded gone.csv: not found, so it stays a link.'
			]);
		});

		it('finds an embedded markdown file’s text, and its own embeds as links', async () => {
			expect((await search('vienna')).found).toMatchObject([
				{
					line: 7,
					section: 'Timings',
					embed: {
						file: 'part.md',
						path: '$.blocks[0].text',
						line: 5,
						section: 'Costs'
					}
				}
			]);
			const steps = (await search('steps')).found;
			expect(steps.map((f) => [f.text, f.line, f.embed?.file])).toEqual([
				['Steps', 5, undefined],
				['Inner steps', 7, 'part.md']
			]);
		});

		it('names the item of a match of each word, and a field', async () => {
			expect(
				(await search('test failed', { words: true })).found
			).toMatchObject([
				{ embed: { path: '$[1]', line: 3 }, parts: { length: 2 } }
			]);
			expect((await search('state', { keys: true })).found).toMatchObject([
				{ key: true, count: 2, embed: { path: '$[0].state' } }
			]);
		});

		it('finds nothing an embedded file’s mask covers', async () => {
			expect((await search('ada@x.cz')).total).toBe(0);
		});

		it('stays in the markdown file with a selection', async () => {
			const r = await search('failed', {}, s({ select: '$.blocks[*]' }));
			expect(r).toEqual({
				found: [],
				total: 0,
				masks: false,
				warnings: []
			});
		});
	});
});

describe('a file a mask on "$" hides whole', () => {
	const files = {
		'shop.json': SHOP,
		'shop.aui.json': '{ "$": { "mask": "redact" } }'
	};

	it('is one mask to select, with no parts to find', async () => {
		const path = write(files);
		expect((await selected(path, '$', o())).map((m) => m.value)).toEqual([
			REDACTED
		]);
		await expect(selected(path, '$..*', o())).rejects.toThrow(/nothing in/);
	});

	it('holds nothing to search, and says that a mask covers values', async () => {
		const { found, masks } = await searchFile(
			write(files),
			{ text: 'novak', keys: true },
			s()
		);
		expect([found, masks]).toEqual([[], true]);
	});
});
