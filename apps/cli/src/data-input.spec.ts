import { linkSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	bytesOf,
	dataInput,
	folderOfInput,
	isSameFile,
	nameOf,
	PipedData
} from './data-input';
import { exportFile, type ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { dataSchemaFile } from './infer-schema';
import { selectFile } from './query-file';

/** Lists what a query selects. */
const selected = async (...a: Parameters<typeof selectFile>) =>
	(await selectFile(...a)).matches;

const folder = new TempFolder();
const o = options<ExportOptions>;
const piped = (text: string, name?: string) =>
	dataInput('select', '-', { 'stdin-name': name }, () =>
		Buffer.from(text)
	) as PipedData;

describe('dataInput', () => {
	it('gives a file by its full path, without reading stdin', () => {
		const got = dataInput('select', 'orders.json', {}, () => {
			throw new Error('read');
		});
		expect(got).toBe(resolve('orders.json'));
		expect(nameOf(got)).toBe('orders.json');
	});

	it('holds what was piped in memory, with no folder to read beside it', () => {
		const got = piped('[{"id":1}]');
		expect(got.name).toBe('stdin');
		expect(bytesOf(got).toString()).toBe('[{"id":1}]');
		expect(folderOfInput(got)).toBeUndefined();
	});

	it('refuses empty data, a second - and a name for a file', () => {
		for (const text of ['', ' \r\n'])
			expect(() => piped(text)).toThrow('select: stdin is empty.');
		for (const flags of [{ options: '-' }, { schema: '-' }, { css: '-' }])
			expect(() =>
				dataInput('export', '-', flags, () => Buffer.from('{}'))
			).toThrow('only one input can come from stdin');
		expect(() =>
			dataInput('select', 'a.json', { 'stdin-name': 'b.yaml' })
		).toThrow('give - as the data file');
	});
});

describe('data from stdin', () => {
	const yaml = 'orders:\n  - id: 1\n';
	const first = async (input: PipedData, query: string) =>
		(await selected(input, query, o()))[0].value;

	it('reads as the name given says', async () => {
		expect(await first(piped(yaml, 'day/orders.yaml'), '$.orders[0].id')).toBe(
			1
		);
		const { doc } = await exportFile(piped(yaml, 'orders.yaml'), o());
		expect(doc.title).toBe('orders');
		expect(doc.fileName).toBe('orders.yaml');
	});

	it('notes text read as nothing but text, unless a name says it is that', async () => {
		const notes = async (input: PipedData) => {
			await selected(input, '$', o());
			return input.notes;
		};
		expect(await notes(piped(yaml))).toEqual([
			expect.stringContaining('--stdin-name orders.yaml')
		]);
		expect(await notes(piped(yaml, 'notes.txt'))).toEqual([]);
		expect(await notes(piped('"abc"'))).toEqual([]);
		expect(await notes(piped('[1]'))).toEqual([]);
		const schema = piped(yaml);
		await dataSchemaFile(schema);
		expect(schema.notes).toHaveLength(1);
	});
});

describe('isSameFile', () => {
	it('knows a file by another name for it: a link', () => {
		const path = folder.write({ 'a.json': '{}', 'b.json': '{}' });
		const link = join(dirname(path), 'link.json');
		linkSync(join(dirname(path), 'a.json'), link);
		const at = (name: string) => join(dirname(path), name);
		expect(isSameFile(at('a.json'), link)).toBe(true);
		expect(isSameFile(at('a.json'), at('b.json'))).toBe(false);
		expect(isSameFile(at('a.json'), at('none.json'))).toBe(false);
	});

	it.runIf(process.platform === 'win32')(
		'knows it in another letter case',
		() => {
			const path = folder.write({ 'a.json': '{}' });
			expect(isSameFile(path, join(dirname(path), 'A.JSON'))).toBe(true);
		}
	);
});
