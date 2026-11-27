import { describe, expect, it } from 'vitest';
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

	it('tells which $refs it couldn’t reach, and leaves the schema to the caller when asked', async () => {
		const missed: string[] = [];
		await readBeside(
			folder({
				'orders.schema.json': '{"$ref":"../defs.json"}'
			}),
			'orders.json',
			'',
			{ missingRef: (p) => missed.push(p) }
		);
		expect(missed).toEqual(['../defs.json']);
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
	it('reads each aui.json from the data’s folder up, nearest first, skipping folders without one', async () => {
		const read = await readFolderAui(
			folder({
				'2026/q3/aui.json': 'q3',
				'aui.json': 'root'
			}),
			'2026/q3/orders.json'
		);
		expect(read).toEqual([
			{ path: '2026/q3/aui.json', text: 'q3' },
			{ path: 'aui.json', text: 'root' }
		]);
	});

	it('for files opened together, reads those above any of them once, the deeper first', async () => {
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
			'2026/aui.json',
			'2025/aui.json',
			'aui.json'
		]);
	});
});
