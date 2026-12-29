// Holds columns whose cells are written several ways to what a person would say of them, worked out by hand from the
// file and never taken from a build: what the page shows, sorts, totals, filters, copies and writes back. Reading a
// cell never changes its text, and every place asks the column, so none may read `$85,000` otherwise than the total.
import { describe, expect, it, vi } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { withComments } from '@arbitrary-ui/core/input/sidecar-options';
import type { ValueEditing } from './render/context';
import { shownCells } from './render/table/picked-copy';
import { settingsApart, TableState } from './render/table/table-state.svelte';
import { changeOf } from './render/value-field';
import { formulaTrialOf, reportOf } from './report';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

interface Column {
	what: string;
	/** Holds the cells as the file writes them, one a line; the lines of `beside` go in a column of their own. */
	cells: string[];
	beside?: string[];
	name?: string;
	by?: ',' | ';' | '|';
	locale?: string;
	/** Lists the cells from the highest, by their place in the file; unset where a person wouldn't sort them so. */
	highest?: number[];
	/** Gives the total as the page writes it: a dash where some cells could be two numbers, none where nothing counts. */
	total?: string;
	/** Says how many of the rows a filter from this number up keeps. */
	from?: [min: number, kept: number];
	/** Lists the numbers a spreadsheet takes from a copy, in the file's order. */
	numbers?: (number | undefined)[];
	/** Says what typing a plain number over the first cell writes into the file. */
	typed?: [typed: string, written: string];
}

const COLUMNS: Column[] = [
	{
		what: 'salaries, one with cents',
		cells: ['$85,000', '$120,000', '$1,050,000', '$97,500', '$62,000.50'],
		highest: [2, 1, 3, 0, 4],
		total: '$1,414,500.50',
		from: [97_500, 3],
		numbers: [85_000, 120_000, 1_050_000, 97_500, 62_000.5],
		typed: ['130000', '$130,000']
	},
	{
		what: 'a bank’s refunds, each written its way',
		cells: ['$1,234.56', '($45.00)', '-$3.00', '$-3.50', '+$2.00', '$1,000'],
		highest: [0, 5, 4, 2, 3, 1],
		total: '$2,185.06',
		from: [2, 3],
		numbers: [1234.56, -45, -3, -3.5, 2, 1000],
		typed: ['-20', '-$20.00']
	},
	{
		what: 'German rents beside areas a program wrote',
		cells: ['1.200 €', '950 €', '2.350 €', '1.890 €'],
		beside: ['54.5', '38.0', '92.5', '61.0'],
		highest: [2, 3, 0, 1],
		total: '€6,390.00',
		from: [1000, 3],
		numbers: [1200, 950, 2350, 1890],
		typed: ['1300', '1.300 €']
	},
	{
		what: 'German prices beside ratings, in a file of semicolons',
		by: ';',
		cells: ['1.299 €', '29 €', '1.049 €'],
		beside: ['4.5', '4.1', '3.9'],
		highest: [0, 2, 1],
		total: '€2,377.00',
		from: [100, 2]
	},
	{
		what: 'amounts that could be two numbers each, whatever stands beside them',
		cells: ['1.200 €', '2.350 €'],
		beside: ['54.5', '1,234.50'],
		total: '—'
	},
	{
		what: 'French prices',
		by: ';',
		cells: ['1 234,50 €', '12,00 €', '99 €', 'gratuit'],
		highest: [0, 2, 1, 3],
		total: '€1,345.50',
		from: [99, 2],
		typed: ['2000.5', '2 000,50 €']
	},
	{
		what: 'Indian prices',
		cells: ['₹1,25,000', '₹950', '₹12,500.50'],
		highest: [0, 2, 1],
		total: '₹138,450.50',
		typed: ['130000', '₹1,30,000']
	},
	{
		what: 'Swiss amounts, a code before them',
		cells: ["CHF 1'234.50", 'CHF 20.00', 'CHF 5'],
		highest: [0, 1, 2],
		total: 'CHF 1,259.50',
		typed: ['1300', "CHF 1'300.00"]
	},
	{
		what: 'Danish prices, some whole',
		by: ';',
		cells: ['1.250,00 kr.', '45,50 kr.', '120 kr.'],
		highest: [0, 2, 1],
		total: 'kr 1,415.50'
	},
	{
		what: 'a file’s negative amounts, its locale stated',
		by: ';',
		locale: 'de',
		cells: ['1.234,56-', '500,00', '20,00-', '2.000,00'],
		total: '1,245.44',
		from: [0, 2]
	},
	{
		what: 'measurements to three decimals, one a note',
		cells: ['314.540', '324.800', '7.5', '-'],
		total: '646.840'
	},
	{
		what: 'German rates, one unknown',
		by: ';',
		cells: ['95,0', '0,5', '1.420', '.'],
		total: '1,515.5'
	},
	{
		what: 'readings, one a note',
		cells: ['10.50', '1,250.25', '40 (est.)', '7'],
		// A note is no number: it comes after all of them, so first from the highest.
		highest: [2, 1, 0, 3],
		total: '1,267.75',
		from: [10, 2]
	},
	...(
		[
			['rents', ['1.200 €', '950 €', '2.350 €', '780 €'], '€5,280.00'],
			['salaries', ['45.000 €', '52.500 €', '61.000 €'], '€158,500.00'],
			['cars', ['18.990 €', '7.500 €', '950 €'], '€27,440.00'],
			['houses', ['289.000 €', '315.000 €', '449.500 €'], '€1,053,500.00'],
			['Italian prices', ['€ 1.250', '€ 800', '€ 3.400'], '€5,450.00'],
			['Polish prices', ['1.200 zł', '850 zł', '3.499 zł'], 'PLN 5,549.00'],
			['Swiss prices', ['CHF 1.200', 'CHF 950', 'CHF 2.300'], 'CHF 4,450.00'],
			['rupiah', ['IDR 15.000', 'IDR 7.500', 'IDR 900'], 'IDR 23,400'],
			['dong', ['25.000 ₫', '8.000 ₫', '500 ₫'], '₫33,500'],
			// A dot in dollars and pounds is a decimal as often: a person has to say.
			['stocks', ['$45.125', '$46.250', '$44.875'], '—'],
			['silver', ['$31.245', '$30.998', '$32.105'], '—'],
			['mixed stocks', ['$9.125', '$10.250', '$8.875'], '—'],
			['coins', ['$189.250', '$2.215', '$1'], '—'],
			['bonds', ['$101.125', '$99.875', '$100'], '—'],
			['parts', ['$2.125', '$1.375', '$12'], '—'],
			['prices by weight', ['$12.500', '$8.250', '$9.995'], '—'],
			['pounds', ['£1.125', '£3.250', '£5'], '—'],
			['dollars by their code', ['1.125 USD', '3.250 USD', '5 USD'], '—'],
			['a free one', ['$1.125', '$0', '$2.375'], '—'],
			['pesos', ['$1.990', '$990', '$12.500'], '—'],
			['dollars with a cent', ['$189.250', '$2.215', '$0.99'], '$192.455']
		] as const
	).map(([what, cells, total]) => ({
		what: `three digits after a dot: ${what}`,
		cells: [...cells],
		total
	})),
	{
		what: 'phone numbers, one a note',
		cells: ['777 123 456', '602 333 444', 'ask']
	},
	{ what: 'company IDs', cells: ['27 082 440', '45 317 054', '(none yet)'] },
	{ what: 'sections', cells: ['1.1', '1.2', '1.10', '1.9', 'Annex'] },
	{ what: 'article numbers', cells: ['4711', '4712', '47-13'] },
	{ what: 'release years', cells: ['1998', '2004', 'unknown'] },
	...(
		[
			['language versions', ['PHP 8.2', 'PHP 7.4', 'PHP 8.1']],
			['catheter sizes', ['12 Fr', '14 Fr', '16 Fr']],
			['Fridays', ['Fr 17', 'Fr 24', 'Fr 31']],
			['feet', ['60 Ft', '75 Ft', '80 Ft']],
			['shoe sizes', ['EUR 42', 'EUR 41.5', 'EUR 41']],
			['pallets', ['EUR 1', 'EUR 6', 'EUR 2']],
			['school districts', ['USD 259', 'USD 512', 'USD 500']],
			['blood tests', ['INR 2.5', 'INR 1.1', 'INR 3']],
			['petrol', ['RON 95', 'RON 98', 'RON 95']],
			['conferences', ['COP 26', 'COP 27', 'COP 28']],
			['attempts', ['TRY 1', 'TRY 2', 'TRY 3']],
			['placeholders', ['$1', '$2', '$3']]
		] as const
	).map(([what, cells]) => ({ what, cells: [...cells], total: undefined })),
	{
		what: 'the same words under a price',
		name: 'price',
		cells: ['EUR 42', 'EUR 41.5', 'EUR 41'],
		highest: [0, 1, 2],
		total: '€124.50'
	}
];
/** Lists the columns of names, whose digits a total asked of them by name adds up as it always did. */
const NAMES = new Set(['sections', 'article numbers', 'release years']);

describe.each(COLUMNS)('$what', ({ cells, beside, by = ',', ...right }) => {
	const { name = 'x', locale } = right;
	const quote = (s: string) => (by !== '|' && s.includes(by) ? `"${s}"` : s);
	const lines = [
		['id', name, 'beside'],
		...cells.map((c, i) => [`r${i}`, c, beside?.[i] ?? 'z'])
	].map((line) => line.map(quote).join(by));
	const { value, comments } = parseResponse(lines.join('\n'), 'a.csv', {
		sourceLocale: locale
	});
	const schemaOptions = withComments(comments, undefined);
	const optionsOf = (options: object) =>
		parseAui(
			JSON.stringify({
				$: { ...(locale && { sourceLocale: locale }) },
				...options
			})
		).auiOptions;
	const report = (options: object) =>
		reportOf(value, optionsOf(options), FORMAT, schemaOptions)[0];
	const x = columnKey(name);
	const stateOf = (options: object) => {
		const auiOptions = optionsOf(options);
		const rows: Row[] = (value as Row['cells'][]).map((c, key) => ({
			key,
			cells: c
		}));
		return new TableState({
			rows: () => rows,
			columns: () => ['id', name, 'beside'].map(columnKey),
			options: () => auiOptions.$,
			path: () => [],
			settings: settingsApart({
				auiOptions,
				schemaOptions,
				format: FORMAT,
				ids: new Map()
			})
		});
	};
	const state = stateOf({});
	const shown = () =>
		shownCells(state.rows.sorted, [x], {
			numeric: state.columns.isNumeric,
			formatted: (c, v, of) => state.columns.formatted(c, v, of),
			locale: 'en-US',
			leaving: (of) => of
		}).map(([cell]) => cell);

	// A number of a stated locale is a number, which shows as the reader writes one.
	it.skipIf(locale)('shows as the file writes it, each value apart', () => {
		const texts = shown().map((c) => c.text);
		// Digits grouped one sure way were always shown the reader's way.
		expect(texts).toEqual(
			cells.map((c) => (c === '1,250.25' ? '1,250.25' : c))
		);
		expect(
			(value as Row['cells'][]).map((r) => r[name]),
			'the value'
		).toEqual(cells);
		const [distinct] = report({ [name]: { aggregate: 'distinct' } }).totals;
		expect(distinct.value).toBe(new Set(cells).size);
	});

	it.skipIf(NAMES.has(right.what))('totals', () => {
		const [total] = report({ [name]: { aggregate: 'sum' } }).totals;
		expect(total?.text.replace(/\s/g, ' ')).toBe(right.total);
	});

	it.runIf(right.highest)('sorts from the highest', () => {
		const sorted = stateOf({ $: { sort: [{ by: name, dir: 'desc' }] } });
		expect(sorted.rows.sorted.map((r) => r.key)).toEqual(right.highest);
	});

	it.runIf(right.from)('filters by its numbers', () => {
		const [min, kept] = right.from!;
		expect(report({ [name]: { filter: { min } } }).shown).toBe(kept);
	});

	it.runIf(right.numbers)('goes into a spreadsheet as numbers', () => {
		expect(shown().map((c) => c.value)).toEqual(right.numbers);
	});

	it.runIf(right.typed)('is written back as its cells are', async () => {
		const [typed, written] = right.typed!;
		const write = vi.fn(() => Promise.resolve(undefined));
		const edit = {
			on: true,
			written: () => cells[0],
			refused: () => undefined,
			write,
			columnSamples: () => [],
			turnsToText: () => false,
			now: (path: unknown) => path,
			started: () => edit as unknown as ValueEditing
		};
		const change = changeOf(
			{
				...settingsApart({ auiOptions: {}, format: FORMAT, ids: new Map() }),
				edit: edit as unknown as ValueEditing,
				maskedAt: () => false
			},
			{
				path: [0, name],
				value: cells[0],
				key: name,
				label: name,
				options: state.columns.columnOptions.get(x)
			}
		);
		if (!('field' in change)) throw new Error('no field');
		await change.field('x', () => ({ among: true })).save(typed);
		expect(write).toHaveBeenCalledWith([0, name], written);
	});
});

it('an order number equals its text beside one that is no number', () => {
	const { value, comments } = parseResponse(
		'order,x\n100123,a\n100124,b\nN-7,c\n',
		'a.csv'
	);
	const [trial] = formulaTrialOf(
		'order == "100123"',
		value,
		{},
		FORMAT,
		withComments(comments, undefined)
	);
	expect(trial.values.map((v) => v.value)).toEqual([true, false, false]);
});

it('groups come in the order of their totals, each in its currency', () => {
	const deals =
		'region,deal\nNorth,"$85,000"\nNorth,"$1,200"\nSouth,"$1,050,000"\nSouth,"$97,500.50"\nEast,"$62,000.50"\nWest,"$990,000"\nMid,$300\n';
	const { value } = parseResponse(deals, 'a.csv');
	const { auiOptions } = parseAui(
		JSON.stringify({
			$: { groupBy: 'region', chart: 'bar', measure: 'deal' },
			deal: { aggregate: 'sum' }
		})
	);
	const { groups } = reportOf(value, auiOptions, FORMAT)[0];
	expect(
		Object.fromEntries(groups!.list.map((g) => [g.label, g.totals[0].text]))
	).toEqual({
		North: '$86,200.00',
		South: '$1,147,500.50',
		East: '$62,000.50',
		West: '$990,000.00',
		Mid: '$300.00'
	});
});
