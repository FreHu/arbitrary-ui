import { afterAll, describe, expect, it } from 'vitest';
import {
	inPart,
	install,
	uninstall,
	withOptions,
	type FileFacts
} from '@arbitrary-ui/core/plugins';
import { EMBED_MAX_BYTES } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { loadEmbed as load, readerFrom } from './markdown-embed';

type Load = Parameters<typeof load>;
/** Reads an embed for a reader of English. */
const loadEmbed = (
	host: Load[0],
	embed: Load[1],
	under: Load[2],
	o?: Partial<Load[3]>
) => load(host, embed, under, { language: 'en', ...o });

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

	it('keeps a token the text it is', async () => {
		const token = madeUpToken();
		const read = await loadEmbed(
			folder({ 'token.json': JSON.stringify(token) }),
			{ path: 'token.json' },
			under
		);
		expect(read).toMatchObject({ kind: 'data', value: token });
	});

	it('keeps a bare token the text it is, in a file named as JSON too', async () => {
		const token = madeUpToken();
		const read = await loadEmbed(
			folder({ 'token.json': token }),
			{ path: 'token.json' },
			under
		);
		expect(read).toMatchObject({ kind: 'data', value: token });
	});

	it('brings the masks of its folder’s aui.json, as opened alone', async () => {
		const read = await loadEmbed(
			folder({
				'in/people.csv': 'email\nann@example.com\n',
				'in/people.aui.json': '{ "email": { "label": "Mail" } }',
				'in/aui.json': '{ "email": { "mask": "email" } }'
			}),
			{ path: 'in/people.csv' },
			under
		);
		expect('beside' in read && read.beside.masks).toEqual({
			email: { mask: 'email' }
		});
	});

	it('reads JSON as its value, with no aui file beside it', async () => {
		const read = await loadEmbed(
			folder({ 'orders.json': '[{ "id": 1 }]' }),
			{ path: 'orders.json' },
			under
		);
		expect(read).toMatchObject({
			kind: 'data',
			value: [{ id: 1 }],
			options: {},
			// Nothing beside it either.
			beside: { unusedMasks: [], schemaFiles: {} }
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

	it('brings what its folder says of a markdown file, its block names placed in it', async () => {
		const read = await loadEmbed(
			folder({
				'in/part.md': '# Part\n\n```csv #sales\na,b\n1,2\n```\n',
				'in/aui.json':
					'{ "$": { "files": [{ "$": { "match": "*.md" }, "$.blocks.sales[].a": { "label": "A" } }] }, "b": { "label": "B" } }'
			}),
			{ path: 'in/part.md' },
			under
		);
		expect('options' in read && read.options).toMatchObject({
			'$.blocks[1].value.blocks[1].value[].a': { label: 'A' },
			'$.blocks[1].value.blocks[].value[].b': { label: 'B' }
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
			size: EMBED_MAX_BYTES + 1,
			limit: EMBED_MAX_BYTES
		});
	});

	it('leaves a file of a kind that doesn’t embed a link, saying so, once it is there', async () => {
		const files = folder({ 'backup.zip': 'PK', 'notes.deck': 'D' });
		for (const path of ['backup.zip', 'notes.deck'])
			expect(await loadEmbed(files, { path }, under)).toEqual({
				kind: 'unreadableKind'
			});
		expect(await loadEmbed(files, { path: 'gone.zip' }, under)).toEqual({
			kind: 'missing'
		});
	});
});

describe('loadEmbed, a plugin’s file', () => {
	/** Holds the facts each read of a tally gave the plugin. */
	const seen: (FileFacts | undefined)[] = [];
	// A stand-in for a plugin whose files embed (Parquet, a workbook): the viewer can't import the real ones.
	install(
		{
			name: 'tallies',
			files: [
				{
					extensions: ['.tally'],
					mime: 'application/octet-stream',
					embeds: true,
					document: (name, bytes, _end, facts) => {
						seen.push(facts);
						const text = new TextDecoder().decode(bytes);
						if (text === 'broken') throw new Error('the tally is torn');
						const rows = text.split(',').map((n) => ({ a: Number(n) }));
						if (text.startsWith('9'))
							return inPart({ rows: rows.slice(0, 1) }, { shown: 1, total: 9 });
						return withOptions({ rows }, { '$.rows[*].a': { label: 'A' } });
					}
				}
			]
		},
		// One that reads its files and doesn't embed them.
		{
			name: 'decks',
			files: [
				{
					extensions: ['.deck'],
					mime: 'application/octet-stream',
					document: () => ({ deck: true })
				}
			]
		}
	);
	afterAll(() => {
		uninstall('tallies');
		uninstall('decks');
	});

	it('reads it as its plugin reads it opened alone, its aui file over what it states', async () => {
		const read = await loadEmbed(
			folder({
				't.tally': '1,2',
				't.aui.json': '{ "$.rows[*].a": { "label": "Amount" } }'
			}),
			{ path: 't.tally' },
			under
		);
		expect(read).toMatchObject({
			kind: 'data',
			value: { rows: [{ a: 1 }, { a: 2 }] },
			options: { '$.blocks[1].value.rows[*].a': { label: 'Amount' } }
		});
		expect(seen.at(-1)?.whole).toBeUndefined();
	});

	it('brings what its folder says of it, over what it states', async () => {
		const read = await loadEmbed(
			folder({
				't.tally': '1,2',
				'aui.json':
					'{ "$": { "files": [{ "$": { "match": "*.tally" }, "$.rows[*].a": { "decimals": 1 } }] } }'
			}),
			{ path: 't.tally' },
			under
		);
		const at = '$.blocks[1].value.rows[*].a';
		expect(read).toMatchObject({
			options: { [at]: { decimals: 1 } },
			beside: { schemaOptions: { [at]: { label: 'A' } } }
		});
	});

	it('says why its plugin couldn’t read it, and how much of a big one shows', async () => {
		const files = folder({ 'torn.tally': 'broken', 'big.tally': '9,9' });
		expect(await loadEmbed(files, { path: 'torn.tally' }, under)).toMatchObject(
			{ kind: 'failed', reason: expect.stringContaining('torn') }
		);
		expect(await loadEmbed(files, { path: 'big.tally' }, under)).toMatchObject({
			kind: 'data',
			part: { shown: 1, total: 9 }
		});
		await loadEmbed(files, { path: 'big.tally' }, under, { whole: true });
		expect(seen.at(-1)?.whole).toBe(true);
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
