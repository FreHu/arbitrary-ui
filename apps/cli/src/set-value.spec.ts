import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pathPattern } from '@arbitrary-ui/core/infer/aui';
import { TempFolder } from './files-testing';
import { selectFile } from './query-file';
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
		for (const key of ['dist-tags', '@type', '$ref', 'a "b"', 'two\nlines'])
			expect(placeNamed(pathPattern(['x', key]))).toEqual(['x', key]);
		expect(placeNamed('$[*].total')).toBeUndefined();
		expect(placeNamed('$..total')).toBeUndefined();
		expect(placeNamed('$[?@.id == 2].total')).toBeUndefined();
	});
});

describe('setValue', () => {
	it('changes the one value in the file, the rest of its text as it was', async () => {
		const path = file('orders.csv', 'id,total\r\n1,10.50\r\n2,7.00\r\n');
		const set = await setValue(path, '$[1].total', '8.25');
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

	it('changes a cell of a markdown file’s table', async () => {
		const md = '| Step | Took |\n| --- | --- |\n| build | 3 s |\n';
		const path = file('report.md', md);
		await setValue(path, '$.blocks[0].rows[0].Took', '4 s');
		expect(readFileSync(path, 'utf8')).toBe(md.replace('3 s', '4 s'));
	});

	it('writes a value the file leaves out: a key an object lacks', async () => {
		const path = file('a.json', '[{ "id": 1, "total": 5 }, { "id": 2 }]\n');
		expect(await setValue(path, '$[1].total', '7')).toMatchObject({
			was: '',
			unchanged: false
		});
		expect(readFileSync(path, 'utf8')).toBe(
			'[{ "id": 1, "total": 5 }, { "id": 2, "total": 7 }]\n'
		);
	});

	it('says when a number became text, and when the file had no such key', async () => {
		const path = file('a.json', '{ "port": 80, "name": "a" }\n');
		expect(await setValue(path, '$.port', 'abc')).toMatchObject({
			numberToText: true
		});
		expect(await setValue(path, '$.prot', '81')).toMatchObject({ added: true });
		const plain = await setValue(path, '$.name', 'b');
		expect(plain).not.toHaveProperty('added');
		expect(plain).not.toHaveProperty('numberToText');
	});

	it('writes nothing where the file has the value already', async () => {
		const path = file('a.json', '{ "a": 1 }\n');
		expect((await setValue(path, '$.a', '1')).unchanged).toBe(true);
	});

	it('keeps the file’s encoding and its byte-order mark', async () => {
		const bom = [0xef, 0xbb, 0xbf];
		const path = file(
			'a.csv',
			new Uint8Array([...bom, ...new TextEncoder().encode('n\nčaj\n')])
		);
		await setValue(path, '$[0].n', 'káva');
		const bytes = readFileSync(path);
		expect([...bytes.subarray(0, 3)]).toEqual(bom);
		expect(new TextDecoder().decode(bytes.subarray(3))).toBe('n\nkáva\n');
	});

	it('writes a character the file’s encoding lacks with the format’s escape, or says it can’t', async () => {
		const latin = (text: string) =>
			Uint8Array.from(text, (c) => c.charCodeAt(0));
		const text = '{"a":"Zoë Müller","b":"naïve café, Bjørn, François"}';
		const json = file('a.json', latin(text));
		expect((await setValue(json, '$.a', 'ř')).now).toBe('\\u0159');
		expect(new Uint8Array(readFileSync(json))).toEqual(
			latin(text.replace('Zoë Müller', '\\u0159'))
		);
		const csv = file('a.csv', latin('a\nnaïve café Bjørn François\n'));
		await expect(setValue(csv, '$[0].a', 'ř')).rejects.toThrow(
			/written in windows-125\d, which has no "ř"/
		);
	});

	it('changes nothing for a query that finds several values, or a value the file doesn’t write', async () => {
		const text = 'id,total\n1,10\n2,7\n';
		const path = file('orders.csv', text);
		await expect(setValue(path, '$[*].total', '1')).rejects.toThrow(
			/finds 2 values/
		);
		// The path it suggests is one it takes.
		await expect(setValue(path, '$[*].total', '1')).rejects.toThrow(
			"such as '$[0].total'."
		);
		await expect(setValue(path, '$[0]', '1')).rejects.toThrow(
			/doesn't write that value/
		);
		expect(readFileSync(path, 'utf8')).toBe(text);
	});

	it('changes a UTF-8 file where the value is, a longer value moving what follows it', async () => {
		const rows = Array.from({ length: 2000 }, (_, i) => `${i},Zoë ${i},${i}`);
		const text = `id,name,total\n${rows.join('\n')}\n`;
		const path = file('people.csv', text);
		await setValue(path, '$[1].name', 'Žofia Nováková');
		expect(readFileSync(path, 'utf8')).toBe(
			text.replace('1,Zoë 1,', '1,Žofia Nováková,')
		);
	});

	it('writes a file in another encoding whole, in that encoding', async () => {
		/** Writes `text` as UTF-16 little-endian, after its byte-order mark. */
		const utf16 = (text: string) =>
			new Uint8Array([
				0xff,
				0xfe,
				...[...text].flatMap((c) => [
					c.charCodeAt(0) & 0xff,
					c.charCodeAt(0) >> 8
				])
			]);
		const path = file('tea.csv', utf16('n\nčaj\n'));
		await setValue(path, '$[0].n', 'čaj!');
		expect([...readFileSync(path)]).toEqual([...utf16('n\nčaj!\n')]);
	});
});

describe('setValue under a mask', () => {
	it('finds the place by the values in the file: a mask is for a recipient', async () => {
		file('a.aui.json', '{ "email": { "mask": "redact" } }');
		const path = file(
			'a.json',
			'[{ "email": "ann@x.com", "pay": 1 }, { "email": "bo@x.com", "pay": 2 }, { "email": "ann@x.com", "pay": 3 }]'
		);
		expect(
			await setValue(path, '$[?@.email=="bo@x.com"].pay', '5')
		).toMatchObject({ was: '2', now: '5' });
		await expect(
			setValue(path, '$[?@.email=="ann@x.com"].pay', '5')
		).rejects.toThrow(
			"finds 2 values in a.json. Name one, such as '$[0].pay'."
		);
	});

	describe('a file whose aui file says how it reads', () => {
		const TEXT =
			'sku;amt;tags;release\nA;1,5;x|y;1.10\nB;2,5;z;1.20\nC;3,5;;1.30\n';
		/** Writes the file and its aui file anew, and gives its path. */
		const german = (name: string) => {
			file(
				`${name}.aui.json`,
				'{ "$": { "sourceLocale": "de" }, "tags": { "separator": "|" }, "release": { "format": "version" } }'
			);
			return file(`${name}.csv`, TEXT);
		};
		/** Gives what `query` finds in the file, as select prints it. */
		const select = async (path: string, query: string) =>
			(await selectFile(path, query, { sidecars: true, language: 'en' }))
				.matches;

		it('finds what select prints: a number, a version', async () => {
			const path = german('found');
			expect(await setValue(path, '$[?@.amt==1.5].amt', '3,5')).toMatchObject({
				was: '1,5',
				now: '3,5'
			});
			expect(
				await setValue(path, "$[?@.release=='1.10'].release", '1.11')
			).toMatchObject({ was: '1.10' });
			expect(await select(path, '$[0]')).toMatchObject([
				{ value: { amt: 3.5, tags: ['x', 'y'], release: '1.11' } }
			]);
		});

		it('says when a value written another way is text among numbers', async () => {
			const path = german('text');
			expect(await setValue(path, '$[1].amt', '4,5')).not.toHaveProperty(
				'numberToText'
			);
			expect(await setValue(path, '$[1].amt', 'n/a')).not.toHaveProperty(
				'numberToText'
			);
			// Into the cell left empty: it held no number, the column did.
			expect(await setValue(path, '$[1].amt', '4.5')).toMatchObject({
				numberToText: true
			});
		});

		it('takes every path select prints, or refuses it by name', async () => {
			const path = german('every');
			for (const { path: at } of await select(path, '$..*')) {
				if (/^\$\[\d\]$/.test(at)) continue;
				const set = setValue(path, at, '1,1');
				if (/tags\[/.test(at))
					await expect(set).rejects.toThrow(/an item of a list in one cell/);
				else await expect(set).resolves.toMatchObject({ now: '1,1' });
			}
			await setValue(path, '$[0].tags', 'p|q|r');
			await setValue(path, '$[2].tags', 's');
			expect(await select(path, '$[*].tags')).toMatchObject([
				{ value: ['p', 'q', 'r'] },
				{ value: ['1,1'] },
				{ value: ['s'] }
			]);
		});
	});

	it('says when a date written another way makes the column’s others text', async () => {
		const dates = (at: string) =>
			`id,at\n1,05.01.2024\n2,${at}\n3,17.03.2024\n`;
		const path = file('dates.csv', dates('06.02.2024'));
		expect(await setValue(path, '$[1].at', '07.02.2024')).not.toHaveProperty(
			'dateToText'
		);
		expect(await setValue(path, '$[1].at', '2024-02-07')).toMatchObject({
			dateToText: true,
			othersToText: true
		});
		writeFileSync(path, dates('06.02.2024'));
		const word = await setValue(path, '$[1].at', 'soon');
		expect(word).toMatchObject({ dateToText: true });
	});

	it('says nothing of a date in a column of notes', async () => {
		const path = file(
			'notes.csv',
			'id,note\n1,call back\n2,2024-01-05\n3,\n4,paid\n'
		);
		for (const at of ['$[2].note', '$[1].note'])
			expect(await setValue(path, at, 'call later')).not.toHaveProperty(
				'dateToText'
			);
	});

	it('says when a word is text in a CSV’s column of numbers', async () => {
		const path = file('plain.csv', 'id,amt\n1,1.5\n2,2.5\n');
		expect(await setValue(path, '$[1].amt', 'lots')).toMatchObject({
			numberToText: true
		});
	});
});

it('JSON lines aren’t changed: another program may add lines as the file is written', async () => {
	const text = '{"a":1}\n{"a":2}\n';
	const path = file('runs.ndjson', text);
	await expect(setValue(path, '$[0].a', '3')).rejects.toThrow(
		"values of this format can't be changed yet"
	);
	expect(readFileSync(path, 'utf8')).toBe(text);
});
