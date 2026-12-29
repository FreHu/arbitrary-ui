import { describe, expect, it } from 'vitest';
import { cellNumbers, separatorsIn } from './numerals';

/** Reads a column none of whose neighbors says anything: its numbers, or undefined where some cell stays text. */
const localNumbers = (cells: string[]) => {
	const { values } = cellNumbers(cells, () => ({})) ?? {};
	return values?.every((v) => typeof v === 'number') ? values : undefined;
};

const VALUES = [0, 7, 12, -1234.5, 0.25, 100000, 1234567.891, -98765432.1];

/** Lists every language the browser formats numbers for, and the regions that write them their own way. */
const LOCALES = [
	...Intl.NumberFormat.supportedLocalesOf(
		Array.from({ length: 26 * 26 }, (_, i) =>
			String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))
		)
	),
	...['de-CH', 'de-AT', 'de-LI', 'fr-CH', 'it-CH', 'en-IN', 'en-ZA', 'en-CH'],
	...['es-MX', 'es-AR', 'pt-PT', 'nl-BE', 'fr-CA', 'ar-EG', 'ar-SA', 'ar-MA'],
	...['fa-AF', 'bn-IN', 'hi-IN', 'mr-IN', 'ne-NP', 'th-u-nu-thai', 'my-MM']
];

describe('localNumbers', () => {
	it('reads back what every locale writes', () => {
		expect(LOCALES.length).toBeGreaterThan(100);
		const wrong: string[] = [];
		for (const locale of LOCALES) {
			const f = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
			const cells = VALUES.map((v) => f.format(v));
			const read = localNumbers(cells);
			if (JSON.stringify(read) !== JSON.stringify(VALUES))
				wrong.push(`${locale}: ${cells.join(' | ')} → ${JSON.stringify(read)}`);
		}
		expect(wrong).toEqual([]);
	});

	it('reads a column written one way', () => {
		expect(localNumbers(['1 234,56', '-12,5', '7'])).toEqual([
			1234.56, -12.5, 7
		]);
		expect(localNumbers(['1.234.567', '12.345'])).toEqual([1234567, 12345]);
		expect(localNumbers(['1’234.5', '980'])).toEqual([1234.5, 980]);
		expect(localNumbers(['1,23,456.78', '9,999'])).toEqual([123456.78, 9999]);
		expect(localNumbers(['١٬٢٣٤٫٥', '٧'])).toEqual([1234.5, 7]);
	});

	it('leaves text what could be read two ways, or isn’t an amount', () => {
		// A thousand, or one and a bit.
		expect(localNumbers(['1,234', '5,678'])).toBeUndefined();
		// Phone numbers.
		expect(localNumbers(['777 123 456', '602 987 654'])).toBeUndefined();
		// Postal codes, dates, IDs with a leading zero.
		expect(localNumbers(['110 00', '602 00'])).toBeUndefined();
		expect(localNumbers(['1.2.2026', '12.03.2026'])).toBeUndefined();
		expect(localNumbers(['007', '1 234'])).toBeUndefined();
	});

	it('reads each cell that reads one way, whatever the others are', () => {
		expect(localNumbers(['1.234,5', '1,234.5'])).toEqual([1234.5, 1234.5]);
		const values = (cells: string[]) =>
			cellNumbers(cells, () => ({}), { commas: true })?.values;
		expect(values(['12', '1,234.50', '40 (est.)'])).toEqual([
			12,
			1234.5,
			'40 (est.)'
		]);
		// Its comma is thousands in one cell and before decimals in another: the third could be either.
		expect(cellNumbers(['1.234,5', '1,234.5', '1,120'], () => ({}))).toEqual({
			values: [1234.5, 1234.5, '1,120'],
			unread: { index: 2, text: '1,120', count: 1 }
		});
	});

	it.each([
		['a code', ['12', '15', '007']],
		['a version', ['1.10', '1.9', '1.2.3']],
		['an address', ['10', '12', '10.0.0.1']],
		['mostly text', ['12', 'x', 'y']]
	])('leaves plain digits text beside %s', (_, cells) => {
		expect(cellNumbers(cells, () => ({}))).toBeUndefined();
	});

	it('leaves what a number doesn’t keep as written', () => {
		const cells = ['$9.50', '5%', '+3', '(1.50)', "'2.50", '1E5', '7'];
		expect(cellNumbers(cells, () => ({}))?.values).toEqual([
			...cells.slice(0, -1),
			7
		]);
	});
});

describe('separatorsIn', () => {
	const thousands = { comma: 'group', dot: 'decimal' };
	it.each([
		['a grouped amount with decimals', [['1,234.50', '7']], thousands],
		['a plain decimal', [['4.5', '3']], thousands],
		['money without decimals', [['€41,850', '€5,180']], { comma: 'group' }],
		['commas twice', [['1,234,567']], { comma: 'group' }],
		['a comma decimal', [['12,5', '3,75']], { comma: 'decimal' }],
		['a percentage', [['12,5 %']], { comma: 'decimal' }],
		[
			'a grouped amount with a comma decimal',
			[['1.234,50']],
			{ comma: 'decimal', dot: 'group' }
		],
		['dots twice', [['1.234.567']], { comma: 'decimal', dot: 'group' }]
	])('reads %s', (_, columns, says) => {
		expect(separatorsIn(columns)).toEqual(
			'dot' in says ? says : expect.objectContaining(says)
		);
	});

	it.each([
		['a column that reads two ways', [['6,420', '5,180']]],
		['a price per liter', [['€1,479', '€1,529']]],
		[
			'text, dates and phone numbers',
			[['1,2 kg'], ['1.2.2026'], ['777 123 456']]
		],
		['columns that disagree', [['4.5'], ['12,5']]],
		['no cells', [[]]]
	])('says nothing from %s', (_, columns) => {
		expect(separatorsIn(columns)).toEqual({});
	});
});
