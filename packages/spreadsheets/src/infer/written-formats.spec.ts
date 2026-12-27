// Holds every number format met in public workbooks to what Excel's rules write under it, but for how a sign and a zero
// are written (expected): three values of each sign, in a sheet shown as its grid and in a table.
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
	const grouped = /[0#],+[0#]/.test(code) && !code.includes('General');
	const whole = !/\.|%|General/.test(code) && !/[0#]\\ [0#]/.test(code);
	return grouped || whole ? bare : bare.replaceAll(',', '');
}

/** Matches what says a direction in words or arrows, which needs no minus. */
const DIRECTION = /[▲▼]|up|down/;

/**
 * Turns what Excel writes under a format into what a reader expects who doesn't know Excel, the two exceptions: a
 * number has the sign it is stored with, never parentheses, and a zero reads 0, never a dash.
 */
function expected(written: string, n: number): string {
	const bare = written.replace(/[()]/g, '');
	if (!n) return /\d/.test(bare) ? bare.replace('+', '') : ZERO;
	return n > 0 || /[-−]/.test(bare) || DIRECTION.test(bare) ? bare : `-${bare}`;
}

/** Stands for a zero Excel writes as a text: it reads 0, with the decimals and the unit of the format's numbers. */
const ZERO = '0, plain';
const isZero = (text: string) => /^[^\d-–—]*0(?:\.0+)?[^\d-–—]*$/.test(text);

/** Lists the cells that show something else than Excel writes, each with what is wrong. */
function differing(
	text: (code: number, value: number) => { text: string; hidden?: true }
): string[] {
	return CODES.flatMap((code, c) =>
		VALUES.flatMap((n, v) => {
			const f = text(c, v);
			const written = WRITTEN[code][v];
			const right = expected(written, n);
			// What Excel leaves blank shows faded, marked as hidden, with its sign.
			if (!written && n < 0 && !f.text.startsWith('-'))
				return [`${code} of ${n}: ${f.text} without its minus`];
			if (written === '' ? f.hidden : !f.hidden)
				if (
					written === ''
					|| (right === ZERO
						? isZero(f.text)
						: compared(f.text, code) === compared(right, code))
				)
					return [];
			return [`${code} of ${n}: ${f.text}, not ${right || 'blank'}`];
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
