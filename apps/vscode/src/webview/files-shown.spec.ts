import { describe, expect, it } from 'vitest';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { unusedMaskNotes } from '@arbitrary-ui/core/input/sidecar-options';
import '../install-core';
import type { FilesMessage } from '../protocol';
import { filesShown } from './files-shown';

/** Shows files compared; none is read again here. */
const shownOf = (m: FilesMessage) =>
	filesShown(m, () => Promise.reject(new Error('Not read here')));

const filesMessage = (m: Partial<FilesMessage>): FilesMessage => ({
	type: 'files',
	files: [
		{ name: 'a.json', text: '{"id": 1}' },
		{ name: 'b.json', text: '{"id": 2}' }
	],
	theme: '',
	language: 'en',
	webMediaSites: [],
	state: { kind: 'follow', uri: 'file:///orders.json' },
	...m
});

describe('filesShown', () => {
	it('shows the files compared, and tells the host what was left out and what is wrong', () => {
		const s = shownOf(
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
		expect(s.skipped.map((f) => f.name)).toEqual(['broken.json']);
		expect(s.problems).toEqual([]);
	});

	it('says which of the files are tokens, for the viewer to say that nobody checked them', () => {
		const { doc } = shownOf(
			filesMessage({
				files: ['old.jwt', 'new.jwt'].map((name) => ({
					name,
					text: madeUpToken({ sub: name })
				}))
			})
		);
		expect(doc.tokens?.map((n) => n.name)).toEqual(['old', 'new']);
	});

	it('names two workbooks of one name by their folders, each with its own aui file', () => {
		const book = (total: number) =>
			JSON.stringify({ Sheet1: [{ total }, { total: 2 }] });
		const s = shownOf(
			filesMessage({
				files: [
					{ name: 'staging/report.xlsx', text: book(1), fromBytes: true },
					{ name: 'prod/report.xlsx', text: book(3), fromBytes: true },
					{
						name: 'staging/report.aui.json',
						text: '{ "total": { "label": "Sum" } }'
					},
					{
						name: 'rules.aui.json',
						text: '{ "$.prod.Sheet1": { "label": "Live" } }'
					}
				]
			})
		);
		expect(Object.keys(JSON.parse(s.doc.text) as object)).toEqual([
			'staging',
			'prod'
		]);
		expect(s.doc.auiOptions).toMatchObject({
			'$.staging.Sheet1[].total': { label: 'Sum' },
			'$.prod.Sheet1': { label: 'Live' }
		});
		expect(s.problems).toEqual([]);
	});

	it('hands the page a mask whose file has another name now, for it to say that it hides nothing', () => {
		const book = (email: string) => JSON.stringify({ Sheet1: [{ email }] });
		// The key the second workbook had while files of one name were numbered.
		const old = "$['(2)'].Sheet1[].email";
		const { doc } = shownOf(
			filesMessage({
				files: [
					{ name: 'north/may.xlsx', text: book('ann@x.com'), fromBytes: true },
					{ name: 'south/may.xlsx', text: book('bob@x.com'), fromBytes: true },
					{
						name: 'rules.aui.json',
						text: JSON.stringify({ [old]: { mask: 'redact' } })
					}
				]
			})
		);
		// The view is the comparison's own: it names no column, so nothing is said of it.
		expect(doc.ownKeys).toEqual({ $: ['view'], [old]: ['mask'] });
		expect(
			unusedMaskNotes([old], JSON.parse(doc.text), doc.auiOptions)
		).toEqual([t('aui.maskUnused', { pattern: old })]);
	});

	it('names what may go on a change, for the viewer to drop: it keeps what is left out', () => {
		const { doc } = shownOf(filesMessage({}));
		expect(Object.keys(doc)).toEqual(
			expect.arrayContaining(['tokens', 'rulesFrom'])
		);
	});

	it('names one data file sent with its aui file, so its name says how to read it', () => {
		const s = shownOf(
			filesMessage({
				files: [
					{ name: 'notes.md', text: '# Notes' },
					{ name: 'notes.aui.json', text: '{}' }
				]
			})
		);
		expect(s.doc.name).toBe('notes.md');
		expect(
			shownOf(
				filesMessage({
					files: ['a.csv', 'b.csv'].map((name) => ({
						name,
						text: 'id,n\n1,1.50\n'
					}))
				})
			).doc.fileOptions
		).toMatchObject({ '$[].n': { sourceDecimals: 2 } });
		expect(shownOf(filesMessage({})).doc.name).toBeUndefined();
	});

	it('reveals an Alt+click in a file read from its bytes, whatever its name', () => {
		const [a, b] = filesMessage({}).files;
		const s = shownOf(filesMessage({ files: [a, { ...b, fromBytes: true }] }));
		expect(s.sourceOf(undefined, ['b', 'id'])).toEqual({ reveal: ['b', 'id'] });
	});

	it('selects an Alt+click in the file the value came from, by its place among the files sent', () => {
		const s = shownOf(filesMessage({}));
		expect(s.sourceOf(undefined, ['b', 'id'])).toMatchObject({
			file: 1
		});
	});

	it('tells files of one name apart by their folders’ languages, whatever number the host gave them', () => {
		const s = shownOf(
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
		expect(JSON.parse(s.doc.text)).toEqual({
			en: { hi: 'Hi' },
			cs: { hi: 'Ahoj' }
		});
		expect(s.doc.auiOptions).toMatchObject({ '$.cs.hi': { hidden: true } });
		expect(s.sourceOf(undefined, ['cs', 'hi'])).toMatchObject({ file: 1 });
	});
});
