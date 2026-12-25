import { describe, expect, it } from 'vitest';
import { combineFiles, type InputFile } from './combine';
import { documentPath, sourceAt } from './combined-source';

const files = [
	{ name: 'appsettings.Production.json', text: '{ "pool": 20 }' },
	{ name: 'appsettings.yaml', text: 'pool: 5\nname: base\n' }
];

describe('sourceAt', () => {
	it.each(['csv', 'txt'])(
		'finds a cell of a table in a .%s file',
		(extension) => {
			const tables = [2, 5].map((n, i) => ({
				name: `${'ab'[i]}.${extension}`,
				text: `id,n\n1,${n}\n2,3\n`
			}));
			const hit = sourceAt(combineFiles(tables), tables, ['a', 0, 'n']);
			expect(hit?.range).toEqual({ start: 7, end: 8 });
		}
	);

	const combined = combineFiles(files);
	const at = (path: (string | number)[]) => {
		const hit = sourceAt(combined, files, path);
		return (
			hit && [
				hit.index,
				hit.name,
				files[hit.index].text.slice(hit.range?.start, hit.range?.end)
			]
		);
	};

	it('finds a value under a file’s key in that file’s own text, YAML too', () => {
		expect(at(['appsettings.Production', 'pool'])).toEqual([
			0,
			'appsettings.Production.json',
			'"pool": 20'
		]);
		expect(at(['appsettings', 'name'])).toEqual([
			1,
			'appsettings.yaml',
			'name: base'
		]);
	});

	it('gives the path in the file, under the file’s key', () => {
		expect(sourceAt(combined, files, ['appsettings', 'name'])?.path).toEqual([
			'name'
		]);
	});

	it('maps a lone file’s paths as they are', () => {
		const one = [files[1]];
		const hit = sourceAt(combineFiles(one), one, ['pool']);
		expect(hit?.index).toBe(0);
		expect(hit?.path).toEqual(['pool']);
		expect(one[0].text.slice(hit!.range!.start, hit!.range!.end)).toBe(
			'pool: 5'
		);
	});

	it('finds nothing under a key no file has, nor for a row of a comparison, which every file has', () => {
		expect(at(['nowhere', 'pool'])).toBeUndefined();
		const rows = '[{"sku": "A-1"}, {"sku": "B-2"}]';
		const days: InputFile[] = [
			{ name: 'monday.json', text: rows },
			{ name: 'tuesday.json', text: rows }
		];
		expect(sourceAt(combineFiles(days), days, ['A-1', 'sku'])).toBeUndefined();
	});
});

describe('documentPath', () => {
	it('goes back the way sourceAt came, a file of several or one alone', () => {
		const two: InputFile[] = [
			{ name: 'en.json', text: '{"save": "Save"}' },
			{ name: 'cs.json', text: '{"save": "Uložit"}' }
		];
		const combined = combineFiles(two);
		for (const s of combined.sources) {
			const name = two[s.index].name;
			const there = documentPath(combined, two, name, ['save']);
			expect(sourceAt(combined, two, there)).toMatchObject({
				name,
				path: ['save']
			});
		}
		const one: InputFile[] = [{ name: 'orders.json', text: '[{"id": 1}]' }];
		expect(
			documentPath(combineFiles(one), one, 'orders.json', [0, 'id'])
		).toEqual([0, 'id']);
	});

	it('leaves a path without a file, or with one not among them, as it is', () => {
		const two: InputFile[] = [
			{ name: 'a.json', text: '{"x": 1}' },
			{ name: 'b.json', text: '{"x": 2}' }
		];
		const combined = combineFiles(two);
		expect(documentPath(combined, two, undefined, ['A-1', 'sku'])).toEqual([
			'A-1',
			'sku'
		]);
		expect(documentPath(combined, two, 'c.json', ['x'])).toEqual(['x']);
	});
});

describe('the format of a file asked about again', () => {
	it('is known: a long table in a text file isn’t read for it at every click', () => {
		let reads = 0;
		const table = {
			name: 'a.txt',
			get text() {
				reads++;
				return 'id,name,price\n1,Pen,2.5\n2,Ink,4.5\n3,Pad,1.5\n';
			}
		};
		const other = { name: 'b.txt', text: table.text };
		const sources = [
			{ index: 0, key: 'a' },
			{ index: 1, key: 'b' }
		];
		const readsOf = () => {
			reads = 0;
			const hit = sourceAt({ sources }, [table, other], ['a', '1', 'name']);
			expect(hit?.range).toBeDefined();
			return reads;
		};
		expect(readsOf()).toBeGreaterThan(readsOf());
	});
});
