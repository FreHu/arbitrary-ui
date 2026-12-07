import { describe, expect, it } from 'vitest';
import type { Decoded, ReadFile } from '@arbitrary-ui/core/input/decode';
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
		const aui = file('trips.aui.json', '{"$.trips": {"sort": "km"}}');
		const s = filesToShow([parquet, aui]);
		expect(s).toMatchObject({
			content: { text: '', auiText: aui.decoded.text },
			aboutOpened: '',
			openedName: 'trips'
		});
		expect(written).toBe(0);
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

	it('leaves what shows when none reads, saying why', () => {
		expect(filesToShow([], skippedOne)).toEqual({
			misnamed: [],
			skipped: skippedOne
		});
		// Only an aui file: nothing to apply it to, and nothing new to say.
		expect(filesToShow([file('aui.json', '{}')])).toEqual({
			misnamed: [],
			skipped: undefined
		});
	});

	it('applies the aui.json files above files opened together, and each file’s own to its part', () => {
		const above = [
			{ path: '2026/aui.json', text: '{ "id": { "label": "No." } }' },
			{ path: 'aui.json', text: '{ "id": { "hidden": true } }' }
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
