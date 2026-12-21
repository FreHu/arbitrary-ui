import { describe, expect, it } from 'vitest';
import { EMBED_MAX_BYTES } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { loadEmbed, readerFrom } from './markdown-embed';

/** Makes a host's reader over files by path; one named `broken` fails as a revoked permission would. */
const folder =
	(files: Record<string, string | Blob>) =>
	(path: string): Promise<Blob | undefined> => {
		if (path === 'broken.csv')
			return Promise.reject(new Error('permission taken back'));
		const f = files[path];
		return Promise.resolve(
			typeof f === 'string' ? new Blob([f]) : (f ?? undefined)
		);
	};
const under = ['blocks', 1, 'value'];

describe('loadEmbed', () => {
	it('reads a CSV as the rows it holds, a table at any size, its aui file beside it under the embed’s place', async () => {
		const read = await loadEmbed(
			folder({
				'data/timings.csv': 'step,ms\nbuild,1200\n',
				'data/timings.aui.json': '{ "ms": { "format": "duration" } }'
			}),
			{ path: 'data/timings.csv' },
			under
		);
		expect(read).toMatchObject({
			kind: 'data',
			value: [{ step: 'build', ms: 1200 }],
			table: true,
			options: { '$.blocks[1].value[].ms': { format: 'duration' } }
		});
	});

	it('reads JSON as its value, with no aui file beside it', async () => {
		const read = await loadEmbed(
			folder({ 'orders.json': '[{ "id": 1 }]' }),
			{ path: 'orders.json' },
			under
		);
		expect(read).toEqual({
			kind: 'data',
			value: [{ id: 1 }],
			options: {}
		});
	});

	it('reads markdown as a document, its own block names placed in it', async () => {
		const read = await loadEmbed(
			folder({
				'part.md': '# Part\n\n```csv #sales\na,b\n1,2\n```\n',
				'part.aui.json': '{ "$.blocks.sales[].a": { "label": "A" } }'
			}),
			{ path: 'part.md' },
			under
		);
		expect(read.kind).toBe('markdown');
		if (read.kind !== 'markdown') return;
		expect(read.doc).toBeInstanceOf(MarkdownDoc);
		expect(read.options).toMatchObject({
			'$.blocks[1].value.blocks[1].value[].a': { label: 'A' }
		});
	});

	it('leaves a markdown file that embeds itself a link', async () => {
		const own = '[Me](me.md "embed")\n';
		expect(
			await loadEmbed(folder({ 'me.md': own }), { path: 'me.md' }, under, {
				own
			})
		).toEqual({ kind: 'self' });
	});

	it('says what kept it from showing: not there, no host to read it, a failed read, a file too large', async () => {
		const files = folder({
			'huge.json': new Blob([new Uint8Array(EMBED_MAX_BYTES + 1)])
		});
		expect(await loadEmbed(files, { path: 'gone.csv' }, under)).toEqual({
			kind: 'missing'
		});
		expect(await loadEmbed(undefined, { path: 'gone.csv' }, under)).toEqual({
			kind: 'missing'
		});
		expect(await loadEmbed(files, { path: 'broken.csv' }, under)).toEqual({
			kind: 'failed',
			reason: 'permission taken back'
		});
		expect(await loadEmbed(files, { path: 'huge.json' }, under)).toEqual({
			kind: 'large',
			size: EMBED_MAX_BYTES + 1
		});
	});

	it('leaves a file of a kind it doesn’t read as data a link, saying so, once it is there', async () => {
		const files = folder({ 'trips.parquet': 'PAR1', 'budget.xlsx': 'PK' });
		for (const path of ['trips.parquet', 'budget.xlsx'])
			expect(await loadEmbed(files, { path }, under)).toEqual({
				kind: 'unreadableKind'
			});
		expect(await loadEmbed(files, { path: 'gone.parquet' }, under)).toEqual({
			kind: 'missing'
		});
	});

	it('reads what an embedded file names from its own folder, a path from the root as it is', async () => {
		const asked: string[] = [];
		const read = readerFrom((p) => {
			asked.push(p);
			return Promise.resolve(undefined);
		}, 'notes/part.md');
		await read('img/a.png');
		await read('../b.png');
		await read('/c.png');
		expect(asked).toEqual(['notes/img/a.png', 'notes/../b.png', '/c.png']);
	});
});
