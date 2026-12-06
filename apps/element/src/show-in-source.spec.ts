import { describe, expect, it } from 'vitest';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { inFile } from './show-in-source';

describe('show-in-source of files compared', () => {
	it('names the file a value is in and its path there, never a range', () => {
		const together = openTogether([
			{ name: 'en.json', text: '{"save": "Save"}' },
			{ name: 'cs.json', text: '{"save": "Uložit"}' }
		]);
		expect(inFile(['en', 'save'], together)).toEqual({
			path: ['save'],
			file: 'en.json'
		});
	});

	it('gives the path alone for a row of a comparison, which every file has', () => {
		const rows = '[{"sku": "A-1"}, {"sku": "B-2"}]';
		const together = openTogether([
			{ name: 'monday.json', text: rows },
			{ name: 'tuesday.json', text: rows }
		]);
		expect(inFile(['A-1', 'sku'], together)).toEqual({ path: ['A-1', 'sku'] });
	});
});
