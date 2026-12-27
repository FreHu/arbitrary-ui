import { describe, expect, it } from 'vitest';
import { csvWarnings, fileWarnings } from './file-warnings';

describe('csvWarnings', () => {
	const row = (line: number) => ({ row: line - 2, line });

	it('names the first places and counts the rest', () => {
		const [w] = csvWarnings({
			strayQuotes: [2, 3, 4, 5, 6, 7, 8].map((line) => ({
				...row(line),
				path: ['rows', line - 2]
			}))
		});
		expect(w.kind).toBe('stray-quotes');
		expect(w.places.map((p) => p.text)).toEqual([
			'line 2',
			'line 3',
			'line 4',
			'line 5',
			'line 6'
		]);
		expect(w.places[0].path).toEqual(['rows', 0]);
		expect(w.more).toBe('…and 2 more');
	});

	it('says of a first line read as data what the reader can do about it', () => {
		const said = (header?: { advised?: boolean; stated?: boolean }) =>
			csvWarnings({ noHeader: true }, { header }).map((w) => w.intro);
		expect(said()[0]).toContain('set "header": true');
		expect(said({ advised: false })[0]).not.toContain('"header"');
		expect(said({ stated: true })).toEqual([]);
	});
});

describe('fileWarnings', () => {
	it('says a name that lies, a guessed encoding and each repeated key, the first few', () => {
		const duplicates = [1, 2, 3, 4, 5, 6].map((i) => ({
			path: [i],
			key: 'id',
			count: 2
		}));
		const lines = fileWarnings('a.csv', {
			misnamed: true,
			decoded: { by: 'guess', encoding: 'windows-1250' },
			duplicates
		});
		expect(lines.slice(0, 2)).toEqual([
			'a.csv: the file name says one type, the contents another. Opened by its contents.',
			"a.csv isn't UTF-8. Guessed to be windows-1250."
		]);
		expect(lines[2]).toBe(
			'a.csv: $[1].id: Written 2 times in this object; only the last value is shown.'
		);
		expect(lines.slice(7)).toEqual(['a.csv: …and 1 more']);
	});

	it('says nothing of a file read as its bytes say', () => {
		expect(
			fileWarnings('a.csv', { decoded: { by: 'bom', encoding: 'utf-16le' } })
		).toEqual([]);
	});
});
