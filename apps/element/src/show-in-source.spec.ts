import { describe, expect, it } from 'vitest';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { inDocument, inFile } from './show-in-source';

const filesOf = (...input: { name: string; text: string }[]) => ({
	input,
	combined: combineFiles(input)
});

describe('where a value of files compared sits', () => {
	it('names the file a path leads into, and the path in it', () => {
		const files = filesOf(
			{ name: 'en.json', text: '{"save": "Save"}' },
			{ name: 'cs.json', text: '{"save": "Uložit"}' }
		);
		const sources = files.combined.sources;
		expect(sources.every((s) => s.key !== undefined)).toBe(true);
		for (const s of sources)
			expect(inFile([s.key!, 'save'], files)).toEqual({
				path: ['save'],
				file: files.input[s.index].name
			});
	});

	it('gives the path alone for a row of a comparison, which every file has', () => {
		const rows = '[{"sku": "A-1"}, {"sku": "B-2"}]';
		const files = filesOf(
			{ name: 'monday.json', text: rows },
			{ name: 'tuesday.json', text: rows }
		);
		expect(inFile(['A-1', 'sku'], files)).toEqual({ path: ['A-1', 'sku'] });
	});

	it('names the file of one that stands alone, with the path as it is', () => {
		const files = filesOf({ name: 'orders.json', text: '[{"id": 1}]' });
		expect(inFile([0, 'id'], files)).toEqual({
			path: [0, 'id'],
			file: 'orders.json'
		});
	});
});

describe('a file and a path in it, as the document they make names it', () => {
	it('goes back the way inFile came, a file of several or one alone', () => {
		const files = filesOf(
			{ name: 'en.json', text: '{"save": "Save"}' },
			{ name: 'cs.json', text: '{"save": "Uložit"}' }
		);
		for (const s of files.combined.sources) {
			const file = files.input[s.index].name;
			expect(inFile(inDocument(['save'], file, files), files)).toEqual({
				path: ['save'],
				file
			});
		}
		const one = filesOf({ name: 'orders.json', text: '[{"id": 1}]' });
		expect(inDocument([0, 'id'], 'orders.json', one)).toEqual([0, 'id']);
	});

	it('leaves a path without a file, or with one not among them, as it is', () => {
		const files = filesOf(
			{ name: 'a.json', text: '{"x": 1}' },
			{ name: 'b.json', text: '{"x": 2}' }
		);
		expect(inDocument(['A-1', 'sku'], undefined, files)).toEqual([
			'A-1',
			'sku'
		]);
		expect(inDocument(['x'], 'c.json', files)).toEqual(['x']);
	});
});
