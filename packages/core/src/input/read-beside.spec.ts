import { describe, expect, it } from 'vitest';
import { refsLeftOut } from '../infer/schema/schema-refs';
import { readBeside, readFolderAui, type FolderReader } from './read-beside';

/** Builds a folder of the given files, by path; a path with `..` isn't reached. */
const folder = (files: Record<string, string>): FolderReader => ({
	read: (p) =>
		Promise.resolve(
			p.startsWith('..') || files[p] === undefined
				? undefined
				: new TextEncoder().encode(files[p])
		)
});

describe('readBeside', () => {
	it('reads the aui file and CSS by the data’s name, nothing of another file’s', async () => {
		const read = await readBeside(
			folder({
				'orders.json': '[]',
				'orders.aui.json': '{}',
				'orders.css': 'td {}',
				'other.aui.json': '{"a":{}}'
			}),
			'orders.json'
		);
		expect(read).toEqual({
			auiText: '{}',
			css: 'td {}',
			schemaFiles: {}
		});
	});

	it('takes the schema the data’s $schema names over name.schema.json, and its $refs from its own folder', async () => {
		const files = {
			'orders.schema.json': '{"title":"beside"}',
			'schemas/orders.json': '{"properties":{"a":{"$ref":"money.json"}}}',
			'schemas/money.json': '{"title":"Total"}'
		};
		const named = await readBeside(
			folder(files),
			'orders.json',
			'{ "$schema": "schemas/orders.json" }'
		);
		expect(named.schemaPath).toBe('schemas/orders.json');
		expect(named.schemaFiles).toEqual({ 'money.json': '{"title":"Total"}' });
		const missing = await readBeside(
			folder(files),
			'orders.json',
			'{ "$schema": "gone.json" }'
		);
		expect(missing.schema).toBe('{"title":"beside"}');
	});

	it('loads the schema named by address, and what it refers to, only through the host', async () => {
		const at = 'https://example.com/';
		const site: Record<string, string> = {
			[`${at}orders.json`]: '{"$ref": "defs.json#/a", "title": "web"}',
			[`${at}defs.json`]:
				'{"a": {"$ref": "orders.json"}, "b": {"$ref": "gone.json"}}'
		};
		const asked: string[] = [];
		const data = `{"$schema": "${at}orders.json"}`;
		const files = folder({
			'orders.schema.json': '{"title": "beside"}',
			'defs.json': '{}'
		});
		const read = await readBeside(files, 'orders.json', data, {
			web: (url) => {
				asked.push(url);
				return Promise.resolve(site[url]);
			}
		});
		expect(asked).toEqual([
			`${at}orders.json`,
			`${at}defs.json`,
			`${at}gone.json`
		]);
		expect(read.schemaPath).toBe(`${at}orders.json`);
		expect(JSON.parse(read.schema!)).toEqual({
			$id: `${at}orders.json`,
			$ref: `${at}defs.json#/a`,
			title: 'web'
		});
		expect(Object.keys(read.schemaFiles)).toEqual([`${at}defs.json`]);
		expect(refsLeftOut(read.schema!, read.schemaFiles)).toEqual([
			`${at}gone.json`
		]);

		const without = await readBeside(files, 'orders.json', data);
		expect(without.schemaPath).toBe('orders.schema.json');
	});

	describe('a schema an aui file names', () => {
		const aui = (schema: string) =>
			JSON.stringify({
				$: { files: [{ $: { match: 'orders-*.csv', schema } }] }
			});
		const files: Record<string, string> = {
			'aui.json': aui('schemas/orders.json'),
			'schemas/orders.json': '{"$ref":"money.json"}',
			'schemas/money.json': '{}'
		};
		const at = async (
			more: Record<string, string>,
			name = 'orders-06.csv',
			text = ''
		) =>
			(await readBeside(folder({ ...files, ...more }), name, text)).schemaPath;

		it('is the folder’s for the files its entry matches, with its $refs', async () => {
			const read = await readBeside(folder(files), 'orders-06.csv');
			expect(read).toMatchObject({
				schema: files['schemas/orders.json'],
				schemaPath: 'schemas/orders.json',
				schemaBy: { kind: 'folder', entry: 0 },
				schemaFiles: { 'money.json': '{}' }
			});
			expect(await at({}, 'returns.csv')).toBeUndefined();
			expect(await at({ 'aui.json': '{ "$": { "files": ' })).toBeUndefined();
		});

		it('gives way to the data’s own, its aui file’s and the one beside it, in that order', async () => {
			const beside = { 'orders-06.schema.json': '{}' };
			const own = {
				...beside,
				'own.json': '{}',
				'orders-06.aui.json': '{ "$": { "schema": "own.json" } }'
			};
			expect(await at(beside)).toBe('orders-06.schema.json');
			expect(await at(own)).toBe('own.json');
			const json = {
				'aui.json': '{ "$": { "schema": "schemas/orders.json" } }',
				'orders.schema.json': '{}',
				'own.json': '{}',
				'orders.aui.json': '{ "$": { "schema": "own.json" } }'
			};
			const text = '{ "$schema": "schemas/money.json" }';
			expect(await at(json, 'orders.json', text)).toBe('schemas/money.json');
			expect(await at(json, 'orders.json')).toBe('own.json');
		});

		it('is the last matching entry’s, before the one at the top', async () => {
			const text = JSON.stringify({
				$: {
					schema: 'schemas/money.json',
					files: [
						{ $: { match: '*.csv', schema: 'gone.json' } },
						{ $: { match: 'orders-*', schema: 'schemas/orders.json' } },
						{ $: { match: 'orders-06.csv' }, schema: { label: 'A field' } }
					]
				}
			});
			expect(await at({ 'aui.json': text })).toBe('schemas/orders.json');
			expect(await at({ 'aui.json': text }, 'x.json')).toBe(
				'schemas/money.json'
			);
		});

		it('is loaded from the web only through the host, and never from outside the folder', async () => {
			const url = 'https://example.com/orders.json';
			const web = folder({ 'aui.json': aui(url) });
			const read = await readBeside(web, 'orders-06.csv', '', {
				web: () => Promise.resolve('{"title":"web"}')
			});
			expect(read.schemaPath).toBe(url);
			expect((await readBeside(web, 'orders-06.csv')).schema).toBeUndefined();
			expect(await at({ 'aui.json': aui('../orders.json') })).toBeUndefined();
		});
	});

	it('leaves the schema to the caller when asked', async () => {
		const without = await readBeside(
			folder({ 'orders.schema.json': '{}' }),
			'orders.json',
			'',
			{ schema: false }
		);
		expect(without.schema).toBeUndefined();
	});
});

describe('readFolderAui', () => {
	it('reads the aui.json in the data’s own folder only, never one above it', async () => {
		const read = await readFolderAui(
			folder({
				'2026/q3/aui.json': 'q3',
				'2026/aui.json': '2026',
				'aui.json': 'root'
			}),
			'2026/q3/orders.json'
		);
		expect(read).toEqual([{ path: '2026/q3/aui.json', text: 'q3' }]);
		expect(
			await readFolderAui(folder({ 'aui.json': 'root' }), '2026/orders.json')
		).toEqual([]);
	});

	it('for files opened together, reads each file’s folder once, in the files’ order', async () => {
		const read = await readFolderAui(
			folder({
				'2026/q3/aui.json': 'q3',
				'2026/aui.json': '2026',
				'2025/aui.json': '2025',
				'aui.json': 'root'
			}),
			['2026/q3/orders.json', '2025/orders.json', '2026/q3/invoices.json']
		);
		expect(read.map((f) => f.path)).toEqual([
			'2026/q3/aui.json',
			'2025/aui.json'
		]);
	});
});
