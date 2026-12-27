// Holds every number format met in public workbooks to what Excel's rules write under it: three values of each sign,
// in a sheet shown as its grid and in a table.
import { install } from '@arbitrary-ui/core/plugins';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { beforeAll, describe, expect, it } from 'vitest';
import { spreadsheetsCore } from '../core';
import { book, shown, type Cell } from './shown-testing';
import { VALUES, WRITTEN } from './written-formats-testing';

beforeAll(() => install(spreadsheetsCore));

const CODES = Object.keys(WRITTEN);

/**
 * Leaves out of a text what shows otherwise than in Excel on purpose: the place of a currency's sign and of a percent
 * sign beside a parenthesis, spaces, and separators of thousands where the format has none but a fraction makes the
 * number long.
 */
function compared(text: string, code: string): string {
	const bare = text.replace(/[\s€£$]/g, '').replace(')%', '%)');
	const grouped = /[0#],+[0#]/.test(code);
	const whole = !/\.|%/.test(code) && !/[0#]\\ [0#]/.test(code);
	return grouped || whole ? bare : bare.replaceAll(',', '');
}

/** Lists the cells that show something else than Excel writes, each with what is wrong. */
function differing(
	text: (code: number, value: number) => { text: string; hidden?: true }
): string[] {
	return CODES.flatMap((code, c) =>
		VALUES.flatMap((n, v) => {
			const f = text(c, v);
			const written = WRITTEN[code][v];
			// What Excel leaves blank shows faded, marked as hidden.
			if (written === '' ? f.hidden : !f.hidden)
				if (
					written === ''
					|| compared(f.text, code) === compared(written, code)
				)
					return [];
			return [`${code} of ${n}: ${f.text}, not ${written || 'blank'}`];
		})
	);
}

const o = { locale: 'en-US', timeZone: 'UTC' };

describe('every number format met', () => {
	it('shows as Excel writes it in a grid', async () => {
		const { sheets, optionsOf } = await shown(
			book({
				Grid: [
					['A title'],
					...CODES.map((code): Cell[] => VALUES.map((v) => [v, code]))
				]
			})
		);
		expect(
			differing((code, value) => {
				const row = sheets.Grid[code + 1];
				const c = 'ABCDEFGHI'[value];
				return formatValue(c, row[c], row, o, optionsOf('Grid', c));
			})
		).toEqual([]);
	});

	it('shows as Excel writes it in a table', async () => {
		const { sheets, optionsOf } = await shown(
			book({
				Table: [
					CODES.map((_, i) => `c${i}`),
					...VALUES.map((v): Cell[] => CODES.map((code) => [v, code]))
				]
			})
		);
		expect(
			differing((code, value) => {
				const row = sheets.Table[value];
				const c = `c${code}`;
				return formatValue(c, row[c], row, o, optionsOf('Table', c));
			})
		).toEqual([]);
	});
});
