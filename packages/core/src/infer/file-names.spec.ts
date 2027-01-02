import { describe, expect, it } from 'vitest';
import { isDataName, pickerTypes, readerKindOf } from './file-names';
import { isDataFile } from '../input/sidecar';
import { parseResponse } from './wire';

describe('readerKindOf', () => {
	it('names the reader of each kind of data, whatever the case', () => {
		expect(readerKindOf('a.json')).toBe('json');
		expect(readerKindOf('a.HAR')).toBe('json');
		expect(readerKindOf('a.yml')).toBe('yaml');
		expect(readerKindOf('a.tsv')).toBe('delimited');
		expect(readerKindOf('a.ndjson')).toBe('log');
		expect(readerKindOf('a.atom')).toBe('xml');
		expect(readerKindOf('a.markdown')).toBe('markdown');
	});

	it('is undefined for anything else, a dotfile of a data name included', () => {
		expect(readerKindOf('notes.txt')).toBeUndefined();
		expect(readerKindOf('drawing.svg')).toBeUndefined();
		expect(readerKindOf('a.json5')).toBeUndefined();
		expect(readerKindOf('a.geojson')).toBeUndefined();
		expect(readerKindOf('a.ipynb')).toBeUndefined();
		expect(readerKindOf('json')).toBeUndefined();
		expect(readerKindOf('.json')).toBeUndefined();
	});
});

describe('the JSON variants the table names', () => {
	const names = ['jsonc', 'har'].map((e) => `a.${e}`);

	it('are data files in a folder, and read as data', () => {
		for (const name of names) {
			expect(isDataName(name)).toBe(true);
			expect(isDataFile(name)).toBe(true);
			expect(parseResponse('{"a": 1}', name).value).toEqual({ a: 1 });
		}
	});

	it('are offered by the file picker, each extension once', () => {
		const offered = Object.values(pickerTypes()).flat();
		expect(new Set(offered).size).toBe(offered.length);
		for (const name of names) expect(offered).toContain(name.slice(1));
		expect(pickerTypes()['application/yaml']).toEqual(['.yaml', '.yml']);
	});
});
