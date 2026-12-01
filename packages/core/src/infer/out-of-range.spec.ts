/**
 * Numbers a double can't hold: past its range (`1e400` reads as Infinity, `1e-400` as 0). Shown as a
 * number, they would show a value the file doesn't hold, with nothing to say so; kept as written, they
 * show what it does.
 */
import { describe, expect, it } from 'vitest';
import { parseDelimited } from './formats/csv';
import { parseJson } from './json';
import { formatValue } from './values';
import { parseResponse } from './wire';

describe('numbers past a double’s range', () => {
	it('JSON keeps them as written', () => {
		expect(
			parseJson(
				'[{"big": 1e400, "tiny": -1e-400, "zero": 0e-500, "fine": 1.5e300}]'
			)
		).toEqual([
			{
				big: '1e400',
				tiny: '-1e-400',
				zero: 0,
				fine: 1.5e300
			}
		]);
		// Integers past 2^53 stay exact, as before.
		expect(parseJson('[12345678901234567890]')).toEqual([
			12345678901234567890n
		]);
	});

	it('YAML keeps them as written', () => {
		expect(
			parseResponse('big: 1e400\ntiny: 1e-400\nfine: 2.5\n', 'a.yaml').value
		).toEqual({
			big: '1e400',
			tiny: '1e-400',
			fine: 2.5
		});
	});

	it('a number in a string or a CSV cell with hundreds of digits stays text', () => {
		const long = `1${'0'.repeat(400)}`;
		const tiny = `0.${'0'.repeat(400)}1`;
		expect(formatValue('amount', long).text).not.toMatch(/∞|Infinity/);
		expect(formatValue('amount', tiny).text).toBe(tiny);
		expect(parseDelimited(`a,b\n1,${tiny}\n2,3\n`).rows[0].b).toBe(tiny);
	});
});

describe('YAML’s own types', () => {
	it('a timestamp shows as the date it names', () => {
		const { value } = parseResponse(
			'at: !!timestamp 2026-11-22\nplain: 2026-11-22\n',
			'a.yaml'
		);
		expect(value).toEqual({ at: '2026-11-22', plain: '2026-11-22' });
	});
});
