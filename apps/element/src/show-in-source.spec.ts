import { describe, expect, it } from 'vitest';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { inFile } from './show-in-source';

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
