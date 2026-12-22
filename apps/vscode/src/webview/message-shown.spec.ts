import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '../install-core';
import type { DocMessage, FilesMessage } from '../protocol';
import { docOptions, docShown, filesShown } from './message-shown';

const state = { kind: 'follow', uri: 'file:///orders.json' } as const;
const settings = {
	theme: '',
	language: 'en',
	webMediaSites: [] as string[],
	state
};

const docMessage = (m: Partial<DocMessage>): DocMessage => ({
	type: 'doc',
	text: '[{"id": 1}]',
	name: 'orders.json',
	modified: 0,
	savesView: false,
	...settings,
	...m
});

const filesMessage = (m: Partial<FilesMessage>): FilesMessage => ({
	type: 'files',
	files: [
		{ name: 'a.json', text: '{"id": 1}' },
		{ name: 'b.json', text: '{"id": 2}' }
	],
	...settings,
	...m
});

/** Reads a workbook's bytes. */
const workbook = () =>
	new Uint8Array(
		readFileSync(
			join(
				import.meta.dirname,
				'../../../../packages/spreadsheets/src/examples/tables/excel-workbook.xlsx'
			)
		)
	);

describe('docOptions', () => {
	const doc = { name: 'orders.json', language: 'en' };

	it('names a schema that isn’t JSON where it was read, as the data’s "$schema" points', () => {
		const { problems } = docOptions({
			...doc,
			schema: '{ nope',
			schemaPath: 'schemas/orders.json'
		});
		expect(problems.map((p) => p.name)).toEqual(['schemas/orders.json']);
	});

	it('names it beside the data when the host read it there', () => {
		const { problems } = docOptions({ ...doc, schema: '{ nope' });
		expect(problems.map((p) => p.name)).toEqual(['orders.schema.json']);
	});
});

describe('docShown', () => {
	it('shows one file’s text with its aui file, and tells the host what the files beside it say wrong', async () => {
		const s = await docShown(
			docMessage({ auiText: '{ "id": { "pinned": "sideways" } }' })
		);
		expect(s.doc).toMatchObject({ text: '[{"id": 1}]', name: 'orders.json' });
		expect(s.replies).toHaveLength(1);
		expect(s.replies[0]).toMatchObject({ type: 'problems' });
		if (s.replies[0].type !== 'problems') throw new Error('not problems');
		expect(s.replies[0].files.map((f) => f.name)).toEqual(['orders.aui.json']);
	});

	it('decodes bytes sent as they are on disk', async () => {
		const s = await docShown(
			docMessage({ text: new TextEncoder().encode('{"a": "č"}') })
		);
		expect(s.doc?.text).toBe('{"a": "č"}');
	});

	it('selects an Alt+click’s range in the file; with no range, nothing', async () => {
		const s = await docShown(docMessage({}));
		expect(s.sourceOf({ start: 2, end: 9 }, [0, 'id'])).toEqual({
			type: 'showInSource',
			start: 2,
			end: 9
		});
		expect(s.sourceOf(undefined, [0, 'id'])).toBeUndefined();
	});

	it('opens a workbook named .csv as the workbook it is, and selects nothing in its bytes', async () => {
		const s = await docShown(
			docMessage({ name: 'export.csv', text: workbook() })
		);
		expect(s.doc?.text).toBe('');
		expect(Object.keys(s.doc?.value as object)).toContain('Orders');
		const path = ['Orders', 0, 'Amount'];
		expect(s.sourceOf({ start: 2, end: 9 }, path)).toEqual({ reveal: path });
	});

	it('shows a file its format can’t read as what is wrong with it', async () => {
		const s = await docShown(
			docMessage({ name: 'book.xlsx', text: new Uint8Array([1, 2, 3]) })
		);
		expect(s.doc?.value).toMatchObject({ file: 'book.xlsx', format: 'XLSX' });
		expect(s.replies.map((r) => r.type)).not.toContain('unreadable');
	});
});

describe('filesShown', () => {
	it('shows the files compared, and tells the host what was left out and what is wrong', () => {
		const s = filesShown(
			filesMessage({
				files: [
					...filesMessage({}).files,
					{ name: 'broken.json', text: '{' },
					{ name: 'rules.aui.json', text: '{ "id": { "compare": false } }' }
				],
				auiName: 'rules.aui.json'
			})
		);
		expect(s.doc).toMatchObject({
			auiName: 'rules.aui.json',
			rulesFrom: { names: ['rules.aui.json'], count: 1 },
			css: ''
		});
		expect(s.replies.map((r) => r.type)).toEqual(['skipped', 'problems']);
	});

	it('names one data file sent with its aui file, so its name says how to read it', () => {
		const s = filesShown(
			filesMessage({
				files: [
					{ name: 'notes.md', text: '# Notes' },
					{ name: 'notes.aui.json', text: '{}' }
				]
			})
		);
		expect(s.doc?.name).toBe('notes.md');
		expect(
			filesShown(
				filesMessage({
					files: ['a.csv', 'b.csv'].map((name) => ({
						name,
						text: 'id,n\n1,1.50\n'
					}))
				})
			).doc?.fileOptions
		).toMatchObject({ '$[].n': { sourceDecimals: 2 } });
		expect(filesShown(filesMessage({})).doc?.name).toBeUndefined();
	});

	it('reveals an Alt+click in a file read from its bytes, whatever its name', () => {
		const [a, b] = filesMessage({}).files;
		const s = filesShown(
			filesMessage({ files: [a, { ...b, fromBytes: true }] })
		);
		expect(s.sourceOf(undefined, ['b', 'id'])).toEqual({ reveal: ['b', 'id'] });
	});

	it('selects an Alt+click in the file the value came from, by its place among the files sent', () => {
		const s = filesShown(filesMessage({}));
		expect(s.sourceOf(undefined, ['b', 'id'])).toMatchObject({
			type: 'showInSource',
			file: 1
		});
	});

	it('tells files of one name apart by their folders’ languages, whatever number the host gave them', () => {
		const s = filesShown(
			filesMessage({
				files: [
					{ name: 'app (1).json', path: 'en/app.json', text: '{"hi": "Hi"}' },
					{ name: 'app (2).json', path: 'cs/app.json', text: '{"hi": "Ahoj"}' },
					{
						name: 'app.aui.json',
						path: 'cs/app.aui.json',
						text: '{"$.hi": {"hidden": true}}'
					}
				]
			})
		);
		expect(JSON.parse(s.doc!.text)).toEqual({
			en: { hi: 'Hi' },
			cs: { hi: 'Ahoj' }
		});
		expect(s.doc?.auiOptions).toMatchObject({ '$.cs.hi': { hidden: true } });
		expect(s.sourceOf(undefined, ['cs', 'hi'])).toMatchObject({ file: 1 });
	});
});
