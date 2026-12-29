// Holds what a person asks of a column (a limit typed as its cells show one, a total, a chart, a filter by day) to an
// answer or to the reason there is none. Nothing is said of a column nobody asked anything of.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { reportOf, tableWarningsOf } from './report';
import { settingsApart, TableState } from './render/table/table-state.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const itemsOf = (name: string, cells: unknown[]) =>
	cells.map((v, id) => ({ id: `r${id}`, [name]: v }));

function optionsOf(options: object) {
	const { auiOptions, errors } = parseAui(JSON.stringify(options));
	expect(errors).toEqual([]);
	return auiOptions;
}
function stateOf(name: string, cells: unknown[], options: object = {}) {
	const auiOptions = optionsOf(options);
	const rows: Row[] = itemsOf(name, cells).map((c, key) => ({ key, cells: c }));
	return new TableState({
		rows: () => rows,
		columns: () => ['id', name].map(columnKey),
		options: () => auiOptions.$,
		path: () => [],
		settings: settingsApart({ auiOptions, format: FORMAT, ids: new Map() })
	});
}

/** Lists columns, a limit typed for each, what it is in the file's numbers and how many cells are from it up. */
const LIMITS: [
	what: string,
	name: string,
	cells: unknown[],
	typed: string,
	limit: number | undefined,
	kept?: number
][] = [
	['ms', 'took_ms', [500, 3_600_000, 7_200_000], '1h', 3_600_000, 2],
	['ms, as a plain number', 'took_ms', [500, 1000, 7000], '1000', 1000, 2],
	['ms, two units', 'took_ms', [500, 5_400_000], '1 h 30 min', 5_400_000, 1],
	['durations as text', 'took', ['PT45M', 'PT1H', 'PT2H'], '1h', 3_600_000, 2],
	['percentages as text', 'load', ['40%', '50%', '9.5%'], '50%', 50, 1],
	['shares of one', 'conversionRate', [0.4, 0.5, 0.95], '50%', 0.5, 2],
	['euros as text', 'x', ['€49.00', '€50.00', '€1,250.00'], '€50', 50, 2],
	['euros, a plain number', 'x', ['€49.00', '€50.00'], '50', 50, 1],
	['dollars as text', 'x', ['$49.00', '$1,250.00'], '$1,250', 1250, 1],
	['cents', 'total_cents', [4900, 5000, 125_000], '50', 5000, 2],
	['bytes', 'size_bytes', [500, 2000, 5_000_000], '2 kB', 2000, 2],
	['another currency', 'x', ['€49.00', '€50.00'], '$50', undefined],
	['another unit', 'took_ms', [500, 1000], '5 kg', undefined],
	['no number', 'took_ms', [500, 1000], '1x', undefined]
];

describe.each(LIMITS)('a limit on %s', (_, name, cells, typed, limit, kept) => {
	it(`reads ${typed} as its field`, () => {
		const { columns } = stateOf(name, cells);
		expect(columns.readLimit(columnKey(name), typed)).toBe(limit);
	});

	it.runIf(kept)('keeps the cells from it up', () => {
		const options = { [name]: { filter: { min: limit } } };
		const [table] = reportOf(itemsOf(name, cells), optionsOf(options), FORMAT);
		expect(table.shown).toBe(kept);
	});
});

it('a limit written as a text in the aui file is refused with a warning, as it takes numbers', () => {
	const { auiOptions, errors } = parseAui('{"x":{"filter":{"min":"1h"}}}');
	expect(errors).toHaveLength(1);
	expect(auiOptions.x?.filter).toBeUndefined();
});

it('a limit in cents takes the currency its cells show', () => {
	const rows = [4900, 5000].map((total_cents, key) => ({
		key,
		cells: { total_cents, currency: 'EUR' }
	}));
	const state = new TableState({
		rows: () => rows,
		columns: () => ['total_cents', 'currency'].map(columnKey),
		options: () => undefined,
		path: () => [],
		settings: settingsApart({ auiOptions: {}, format: FORMAT, ids: new Map() })
	});
	const read = (typed: string) =>
		state.columns.readLimit(columnKey('total_cents'), typed);
	expect([read('€50'), read('50')]).toEqual([5000, 5000]);
});

const RATES = ['€50/mo', '€95/mo', '~5', 'free', 'on request'];
const DATES = ['15.03.2024', '02.04.2024', '2024-03-17', '28.02.2023'];
/** Lists what is asked of a column of texts, and what of the answer names: how many cells, and one of them. */
const ASKED: [
	what: string,
	cells: string[],
	options: object,
	says: string[] | undefined
][] = [
	['a sum of rates', RATES, { x: { aggregate: 'sum' } }, ['3 cells', '€50/mo']],
	['a lowest rate', RATES, { x: { aggregate: 'min' } }, ['3 cells', '€50/mo']],
	[
		'a filter of rates from 40 up',
		RATES,
		{ x: { filter: { min: 40 } } },
		['3 cells', '€50/mo']
	],
	[
		'a chart of rates',
		RATES,
		{ $: { groupBy: 'id', chart: 'bar', measure: 'x' } },
		['3 cells', '€50/mo']
	],
	[
		'a filter by day where dates are written two ways',
		DATES,
		{ x: { filter: { from: '2024-03-01' } } },
		['3 cells', '15.03.2024']
	],
	[
		'a filter of amounts, one a note',
		['25', '30.50', '40 (est.)'],
		{ x: { filter: { min: 25 } } },
		['1 cell', '40 (est.)']
	],
	// Its total says "2 of 3 counted" by itself.
	[
		'a sum, one a note',
		['25', '30.50', '40 (est.)'],
		{ x: { aggregate: 'sum' } },
		undefined
	],
	['a sum of words', ['a', 'b'], { x: { aggregate: 'sum' } }, undefined],
	['a count of rates', RATES, { x: { aggregate: 'count' } }, undefined],
	['rates kept by a word', RATES, { x: { filter: ['free'] } }, undefined],
	['rates nobody asked of', RATES, {}, undefined]
];

describe.each(ASKED)('%s', (_, cells, options, says) => {
	const told = (texts: (string | undefined)[] = []) => {
		expect(texts).toHaveLength(says ? 1 : 0);
		for (const s of says ?? []) expect(texts[0]).toContain(s);
	};
	const items = itemsOf('x', cells);
	it('says why on the page', () => {
		told(stateOf('x', cells, options).rows.formulaProblems.map((p) => p.text));
	});
	it('says why in the report', () => {
		told(reportOf(items, optionsOf(options), FORMAT)[0].warnings);
	});
	it('says why as an exported page is written', () => {
		told(tableWarningsOf(items, optionsOf(options), FORMAT));
	});
});
