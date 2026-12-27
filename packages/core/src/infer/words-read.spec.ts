import { describe, expect, it } from 'vitest';
import { cellReading, EACH, layered, parseAui, resolveOptions } from './aui';
import { applyFilters, filterFromOption, optionFromFilter } from './filters';
import type { Row } from './shape';
import { parseResponse } from './wire';

/** Reads a German file with options on its column `c`, as the page holds them. */
function german(name: string, text: string, own: object) {
	const { auiOptions } = parseAui(
		JSON.stringify({ $: { sourceLocale: 'de-DE' }, c: own })
	);
	const read = parseResponse(text, name, cellReading(auiOptions));
	const options = layered(
		resolveOptions(read.comments, [EACH, 'c']),
		resolveOptions(auiOptions, [EACH, 'c'])
	)!;
	const rows = (read.value as Record<string, unknown>[]).map(
		(cells, key): Row => ({ key, cells })
	);
	const kept = () => {
		const filter = filterFromOption(options.filter!, 'other', () => []);
		return applyFilters(rows, new Map([['c', filter!]])).map((r) => r.cells.k);
	};
	return { options, kept };
}

const CSV = 'k;c\na;ja\nb;nein\n';
const AMOUNTS = 'k;c\na;1.420,50\nb;9,50\nc;1.420,50\n';
const DATES = 'k;c\na;15.03.2024\nb;16.04.2024\n';

describe('options name values as the file writes them, whatever its locale reads', () => {
	it.each([
		[CSV, ['ja'], ['a']],
		[CSV, { contains: ['ja'] }, ['a']],
		[CSV, { contains: ['nei'] }, ['b']],
		[CSV, { equals: ['Ja'] }, ['a']],
		[AMOUNTS, ['1.420,50'], ['a', 'c']],
		[AMOUNTS, { contains: ['420,'] }, ['a', 'c']],
		[AMOUNTS, { equals: ['9,50'] }, ['b']],
		[DATES, ['15.03.2024'], ['a']],
		[DATES, { contains: ['.03.'] }, ['a']]
	])('%j filtered by %j', (text, filter, keys) => {
		expect(german('a.csv', text, { filter }).kept()).toEqual(keys);
	});

	it('in JSON too', () => {
		const text = '[{"k":"a","c":"ja"},{"k":"b","c":"nein"}]';
		expect(german('a.json', text, { filter: ['nein'] }).kept()).toEqual(['b']);
		expect(
			german('a.json', text, { filter: { contains: ['nei'] } }).kept()
		).toEqual(['b']);
	});

	it('names and colors them; a value named as read keeps its own', () => {
		const { options } = german('a.csv', CSV, {
			values: { ja: 'Bezahlt', nein: 'Offen', false: 'Nicht bezahlt' },
			tones: { ja: 'good' }
		});
		expect(options.values).toMatchObject({
			true: 'Bezahlt',
			false: 'Nicht bezahlt'
		});
		expect(options.tones).toMatchObject({ true: 'good' });
		expect(
			german('a.csv', AMOUNTS, { values: { '1.420,50': 'Rate' } }).options
				.values
		).toMatchObject({ '1420.5': 'Rate' });
	});

	it('a filter picked on the page reads back as it was picked', () => {
		const { options } = german('a.csv', AMOUNTS, {});
		const keep = new Set(['1.234'] as never[]);
		const saved = optionFromFilter(
			{ kind: 'values', keep },
			['1.234', '2', '3'] as never[],
			options.reading
		);
		expect(saved).toEqual([1.234]);
		expect(german('a.csv', AMOUNTS, { filter: saved }).options.filter).toEqual([
			1.234
		]);
	});
});
