import { describe, expect, it } from 'vitest';
import { refsLeftOut } from '../infer/schema/schema-refs';
import { readBeside, readFolderAui, type FolderReader } from './read-beside';

/** Builds a folder of the given files, by path; a path with `..` isn't reached. */
const folder = (files: Record<string, string>): FolderReader => ({
	read: (p) => Promise.resolve(p.startsWith('..') ? undefined : files[p])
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
