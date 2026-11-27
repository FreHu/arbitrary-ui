import { describe, expect, it } from 'vitest';
import { readBeside, readFolderLabels, type FolderReader } from './read-beside';

/** Builds a folder of the given files, by path; a path with `..` isn't reached. */
const folder = (files: Record<string, string>): FolderReader => ({
	read: (p) => Promise.resolve(p.startsWith('..') ? undefined : files[p]),
	names: () =>
		Promise.resolve(Object.keys(files).filter((p) => !p.includes('/')))
});

describe('readBeside', () => {
	it('reads the options, CSS, own labels and each language’s labels by the data’s name, nothing of another file’s', async () => {
		const read = await readBeside(
			folder({
				'orders.json': '[]',
				'orders.hints.json': '{}',
				'orders.css': 'td {}',
				'orders.labels.json': '{"a":{"cs":"A"}}',
				'orders.cs.labels.json': '{"a":"A"}',
				'other.de.labels.json': '{}'
			}),
			'orders.json'
		);
		expect(read).toEqual({
			auiOptions: '{}',
			css: 'td {}',
			ownLabels: '{"a":{"cs":"A"}}',
			labels: { cs: '{"a":"A"}' },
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

describe('readFolderLabels', () => {
	it('reads each labels.json from the data’s folder up, nearest first, skipping folders without one', async () => {
		const read = await readFolderLabels(
			folder({
				'2026/q3/labels.json': 'q3',
				'labels.json': 'root'
			}),
			'2026/q3/orders.json'
		);
		expect(read).toEqual([
			{ path: '2026/q3/labels.json', text: 'q3' },
			{ path: 'labels.json', text: 'root' }
		]);
	});
});
