import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import type { Decoded } from '@arbitrary-ui/core/input/text-in';
import '@arbitrary-ui/shipped/install-core';
import { filesToShow, namesTogether } from './files-to-show';

/** Reads `text` as the file `name`, its encoding known unless `by` says otherwise. */
const file = (
	name: string,
	text: string,
	more: Partial<ReadFile> & { by?: Decoded['by'] } = {}
): ReadFile => {
	const { by = 'utf-8', ...rest } = more;
	return {
		name,
		bytes: new Uint8Array(),
		decoded: { text, encoding: 'utf-8', by },
		...rest
	};
};

const skippedOne = [{ name: 'broken.bin', error: 'unreadable' }];

describe('filesToShow', () => {
	it('shows one file as itself, with nothing to compare', () => {
		const s = filesToShow([file('orders.json', '[{"id":1}]')]);
		expect(s).toMatchObject({
			misnamed: [],
			content: { text: '[{"id":1}]' },
			openedName: 'orders',
			comparison: undefined,
			comparedProblems: []
		});
	});

	it('shows one file read from its bytes as its document, its JSON never written, its aui file kept', () => {
		let written = 0;
		const parquet: ReadFile = {
			name: 'trips.parquet',
			bytes: new Uint8Array(),
			value: { trips: [{ km: 2 }] },
			decoded: {
				get text() {
					written++;
					return '{"trips":[{"km":2}]}';
				},
				encoding: 'utf-8',
				by: 'utf-8'
			}
		};
		const aui = file('trips.aui.json', '{"$.trips": {"sort": [{"by": "km"}]}}');
		const s = filesToShow([parquet, aui]);
		expect(s).toMatchObject({
			content: { text: '', auiText: aui.decoded.text },
			aboutOpened: '',
			openedName: 'trips'
		});
		expect(written).toBe(0);
	});

	it('compares files of one name by their folders’ languages, and names them so', () => {
		const s = filesToShow(
			[
				file('app.json', '{"hi":"Hi"}', { path: 'locales/en/app.json' }),
				file('app.json', '{"hi":"Ahoj"}', { path: 'locales/cs/app.json' })
			],
			[],
			undefined,
			[{ path: 'locales/en/aui.json', text: '{}' }]
		);
		expect(s).toMatchObject({
			openedName: 'en/app + cs/app',
			content: { compared: [{ key: 'en' }, { key: 'cs' }] }
		});
	});

	it('names pictures and workbooks of one name by their folders, their aui files with them', () => {
		const opened = (name: string, value: Record<string, unknown>) =>
			['north', 'south'].map((dir) =>
				file(name, JSON.stringify(value), { value, path: `${dir}/${name}` })
			);
		const pictures = filesToShow(opened('logo.png', { image: 'logo.png' }));
		if (!('content' in pictures)) throw new Error('nothing shown');
		// The page asks for each picture by the name in its document.
		const names = ['north/logo.png', 'south/logo.png'];
		expect(JSON.parse(pictures.content.text)).toEqual(
			names.map((image) => ({ image }))
		);
		expect(pictures.opened.map((f) => f.name)).toEqual(names);

		const books = filesToShow([
			...opened('may.xlsx', { Sheet1: [{ total: 1 }] }),
			file('may.aui.json', '{"total": {"label": "Sum"}}', {
				path: 'south/may.aui.json'
			})
		]);
		expect(books).toMatchObject({
			openedName: 'north/may + south/may',
			content: {
				compared: [{ key: 'north' }, { key: 'south' }],
				parts: { '$.south.Sheet1[].total': { label: 'Sum' } }
			}
		});
	});

	it('compares several, keeping their files for an export', () => {
		const a = file('a.json', '{"x":1}');
		const b = file('b.json', '{"x":2}');
		const s = filesToShow([a, b]);
		if (!('content' in s)) throw new Error('nothing shown');
		expect(s.openedName).toBe('a + b');
		expect(s.comparison?.files).toEqual([a, b]);
		expect(s.comparison?.text).toBe(s.content.text);
	});

	it('keeps what each file compared states: a CSV’s decimals, a workbook’s number formats', () => {
		const stated = (...files: ReadFile[]) => {
			const s = filesToShow(files);
			return 'content' in s ? s.content.stated : undefined;
		};
		expect(
			stated(file('a.csv', 'id,n\n1,1.50\n'), file('b.csv', 'id,n\n1,2.25\n'))
		).toMatchObject({ '$[].n': { sourceDecimals: 2 } });
		const sheet = (name: string, currency: string): ReadFile => ({
			...file(name, '{"Prices":[{"n":1}]}'),
			auiOptions: { '$.Prices[*].n': { currency } }
		});
		expect(stated(sheet('a.json', 'EUR'), sheet('b.json', 'USD'))).toEqual({
			'$.a.Prices[*].n': { currency: 'EUR' },
			'$.b.Prices[*].n': { currency: 'USD' }
		});
	});

	it("applies a schema dropped with its data, and names a folder's files by the folder", () => {
		const s = filesToShow(
			[
				file('orders.json', '[]'),
				file('orders.schema.json', '{"type":"array"}')
			],
			[],
			'shop'
		);
		expect(s).toMatchObject({
			content: { text: '[]', schema: '{"type":"array"}' },
			openedName: 'shop',
			openedFolder: 'shop'
		});
	});

	it('applies CSS opened with its data', () => {
		const css = '.au-th { color: red }';
		const s = filesToShow([file('orders.json', '[]'), file('orders.css', css)]);
		expect(s).toMatchObject({ content: { text: '[]', css }, skipped: [] });
		// Alone, or named after no file with it, it is a file like any other.
		expect(filesToShow([file('orders.css', css)])).toMatchObject({
			content: { text: css }
		});
	});

	it('says that the CSS and schema of one file compared apply to neither', () => {
		const s = filesToShow([
			file('a.json', '{ "x": 1 }'),
			file('b.json', '{ "x": 2 }'),
			file('a.css', 'td {}'),
			file('b.schema.json', '{}')
		]);
		expect('comparedProblems' in s && s.comparedProblems).toEqual(
			['a.css', 'b.schema.json'].map((name) => ({
				name,
				error: t('app.besideOneOnly')
			}))
		);
		expect(s.skipped).toEqual([]);
	});

	it('shows a schema dropped alone as data', () => {
		const s = filesToShow([file('orders.schema.json', '{"type":"array"}')]);
		expect(s).toMatchObject({ content: { text: '{"type":"array"}' } });
	});

	it('lists files whose encoding was guessed, and files misnamed', () => {
		const guessed = file('old.csv', 'a;b', { by: 'guess' });
		const s = filesToShow([
			guessed,
			file('song.mp3', '{}', { misnamed: true })
		]);
		expect(s).toMatchObject({ guessed: [guessed], misnamed: ['song.mp3'] });
	});

	it('shows an empty file as itself: there is something to write in it', () => {
		expect(filesToShow([file('empty.csv', '')])).toMatchObject({
			content: { text: '' },
			openedName: 'empty'
		});
	});

	it('names every file where several open and all are empty, leaving what shows', () => {
		const empty = (name: string) => ({ name, error: t('files.empty') });
		for (const names of [
			['a.csv', 'b.json'],
			['a.csv', 'b.csv'],
			['a.json', 'b.xml', 'c.md']
		]) {
			const s = filesToShow(
				names.map((n) => file(n, n === 'b.csv' ? ' \n' : ''))
			);
			expect(s.skipped).toEqual(names.map(empty));
			expect(s).not.toHaveProperty('content');
		}
	});

	it('says a file is empty, not what its reader makes of that, and shows the others', () => {
		expect(
			filesToShow([file('a.json', ''), file('b.json', '{"id":1}')])
		).toMatchObject({
			content: { text: '{"id":1}' },
			skipped: [{ name: 'a.json', error: t('files.empty') }]
		});
	});

	it('leaves what shows when none reads, saying why', () => {
		const nothing = filesToShow([], skippedOne);
		expect(nothing.skipped).toBe(skippedOne);
		expect(nothing).not.toHaveProperty('content');
	});

	it('shows aui files as their data where there is nothing they could apply to', () => {
		expect(
			filesToShow([file('orders.aui.json', '{"id":{"label":"No."}}')])
		).toMatchObject({
			content: { text: '{"id":{"label":"No."}}', auiText: undefined },
			skipped: []
		});
		// Two are compared, as any two files.
		expect(
			filesToShow([file('a.aui.json', '{}'), file('b.aui.json', '{"x":1}')])
		).toMatchObject({ comparison: { sources: [{}, {}] } });
	});

	it('applies the aui.json of the folder of files opened together, and each file’s own to its part', () => {
		const above = [
			{ path: '2026/aui.json', text: '{ "id": { "label": "No." } }' }
		];
		const s = filesToShow(
			[
				file('a.json', '{"id":1}'),
				file('b.json', '{"id":2}'),
				file('a.aui.json', '{ "$.id": { "label": "A id" } }')
			],
			[],
			'2026',
			above
		);
		if (!('content' in s)) throw new Error('nothing shown');
		expect(s.content.folderAui).toEqual(above);
		expect(s.content.parts).toEqual({ '$.a.id': { label: 'A id' } });
		expect(s.comparedProblems).toEqual([]);
	});

	it('names the aui file the options editor holds and the rules it brings, leaving its own problems to the editor', () => {
		const s = filesToShow([
			file('a.json', '{"id":1}'),
			file('b.json', '{"id":2}'),
			file('rules.aui.json', '{ "id": { "compare": false, "pinned": "x" } }')
		]);
		expect(s).toMatchObject({
			auiName: 'rules.aui.json',
			rules: { names: ['rules.aui.json'], count: 1 },
			comparedProblems: []
		});
		const alone = filesToShow([
			file('a.json', '{"id":1}'),
			file('a.aui.json', '{}')
		]);
		expect(alone).toMatchObject({ auiName: 'a.aui.json' });
	});
});

describe('namesTogether', () => {
	it('names two files by both, more by the first and how many others', () => {
		expect(namesTogether(['a.json'])).toBe('a.json');
		expect(namesTogether(['a.json', 'b.json'])).toBe('a.json + b.json');
		expect(
			namesTogether(Array.from({ length: 11 }, (_, i) => `p${i}.webp`))
		).toBe('p0.webp and 10 more files');
		expect(namesTogether(['a', 'b', 'c'])).toBe('a and 2 more files');
	});
});
