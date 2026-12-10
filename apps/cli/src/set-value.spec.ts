import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TempFolder } from './files-testing';
import { placeNamed, setValue } from './set-value';

const folder = new TempFolder();

/** Writes `text` as `name` into the spec's folder and gives its path. */
function file(name: string, text: string | Uint8Array): string {
	const path = join(folder.dir, name);
	writeFileSync(path, text);
	return path;
}

describe('placeNamed', () => {
	it('reads a query that names one place, and no query that searches', () => {
		expect(placeNamed('$[1].total')).toEqual([1, 'total']);
		expect(placeNamed("$.blocks[0].rows[2]['Took (s)']")).toEqual([
			'blocks',
			0,
			'rows',
			2,
			'Took (s)'
		]);
		expect(placeNamed('$')).toEqual([]);
		expect(placeNamed('$[*].total')).toBeUndefined();
		expect(placeNamed('$..total')).toBeUndefined();
		expect(placeNamed('$[?@.id == 2].total')).toBeUndefined();
	});
});

describe('setValue', () => {
	it('changes the one value in the file, the rest of its text as it was', () => {
		const path = file('orders.csv', 'id,total\r\n1,10.50\r\n2,7.00\r\n');
		const set = setValue(path, '$[1].total', '8.25');
		expect(set).toEqual({
			path: '$[1].total',
			was: '7.00',
			now: '8.25',
			unchanged: false
		});
		expect(readFileSync(path, 'utf8')).toBe(
			'id,total\r\n1,10.50\r\n2,8.25\r\n'
		);
	});

	it('changes a cell of a markdown file’s table', () => {
		const md = '| Step | Took |\n| --- | --- |\n| build | 3 s |\n';
		const path = file('report.md', md);
		setValue(path, '$.blocks[0].rows[0].Took', '4 s');
		expect(readFileSync(path, 'utf8')).toBe(md.replace('3 s', '4 s'));
	});

	it('writes a value the file leaves out: a key an object lacks', () => {
		const path = file('a.json', '[{ "id": 1, "total": 5 }, { "id": 2 }]\n');
		expect(setValue(path, '$[1].total', '7')).toMatchObject({
			was: '',
			unchanged: false
		});
		expect(readFileSync(path, 'utf8')).toBe(
			'[{ "id": 1, "total": 5 }, { "id": 2, "total": 7 }]\n'
		);
	});

	it('writes nothing where the file has the value already', () => {
		const path = file('a.json', '{ "a": 1 }\n');
		expect(setValue(path, '$.a', '1').unchanged).toBe(true);
	});

	it('keeps the file’s encoding and its byte-order mark', () => {
		const bom = [0xef, 0xbb, 0xbf];
		const path = file(
			'a.csv',
			new Uint8Array([...bom, ...new TextEncoder().encode('n\nčaj\n')])
		);
		setValue(path, '$[0].n', 'káva');
		const bytes = readFileSync(path);
		expect([...bytes.subarray(0, 3)]).toEqual(bom);
		expect(new TextDecoder().decode(bytes.subarray(3))).toBe('n\nkáva\n');
	});

	it('changes nothing for a query that finds several values, or a value the file doesn’t write', () => {
		const text = 'id,total\n1,10\n2,7\n';
		const path = file('orders.csv', text);
		expect(() => setValue(path, '$[*].total', '1')).toThrow(/finds 2 values/);
		expect(() => setValue(path, '$[0]', '1')).toThrow(
			/doesn't write that value/
		);
		expect(readFileSync(path, 'utf8')).toBe(text);
	});
});
