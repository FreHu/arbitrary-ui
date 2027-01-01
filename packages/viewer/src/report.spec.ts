// What the report counts, case by case. report.svelte.spec.ts holds it to what the page shows.
import { describe, expect, it } from 'vitest';
import { parseAui, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { keysSet } from '@arbitrary-ui/core/infer/column-names';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { MarkdownDoc, parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import {
	documentReport,
	formulaTrialOf,
	reportOf,
	tableWarningsOf
} from './report';
import {
	euroGroupMeasures,
	mixedCurrencyRows as mixed
} from './render/currency-testing';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const squash = (s: string) => s.replace(/\s+/g, ' ');

function auiOf(options: object): AuiOptions {
	const { auiOptions, errors } = parseAui(JSON.stringify(options));
	expect(errors).toEqual([]);
	return auiOptions;
}

const report = (value: unknown, options: object = {}) =>
	reportOf(value, auiOf(options), FORMAT);

describe('reportOf', () => {
	it('tells two totals apart by the prefix their columns’ headings keep', () => {
		const total = { aggregate: 'sum' };
		const [table] = report(
			[
				{ 'g:price': 1, 's:price': 2 },
				{ 'g:price': 3, 's:price': 4 }
			],
			{ 'g:price': total, 's:price': total }
		);
		expect(table.totals.map((x) => x.label)).toEqual(['G Price', 'S Price']);
	});

	it('reports a table with its rows, and no totals or groups the options don’t ask for', () => {
		expect(
			report([
				{ a: 1, b: 'x' },
				{ a: 2, b: 'y' }
			])
		).toEqual([
			{
				path: '$',
				items: 2,
				shown: 2,
				columns: [
					{ name: 'a', kind: 'number' },
					{ name: 'b', kind: 'text' }
				],
				filters: [],
				totals: []
			}
		]);
	});

	it('names a column’s heading where the options give one', () => {
		const [table] = report(
			[
				{ a: 1, b: 'x' },
				{ a: 2, b: 'y' }
			],
			{ a: { label: 'Amount' } }
		);
		expect(table.columns).toEqual([
			{ name: 'a', kind: 'number', label: 'Amount' },
			{ name: 'b', kind: 'text' }
		]);
	});

	it('lists the fields beside the tables, and none of a markdown file’s text', () => {
		const rows = [1, 2, 3].map((id) => ({ id, price: id * 10 }));
		const { tables, fields, moreFields } = documentReport(
			{ currency: 'EUR', note: 'x'.repeat(100), meta: { page: 1 }, rows },
			auiOf({}),
			FORMAT
		);
		expect(tables.map((t) => t.path)).toEqual(['$.rows']);
		expect(fields).toEqual([
			{ path: '$.currency', value: 'EUR' },
			{ path: '$.note', value: `${'x'.repeat(79)}…` },
			{ path: '$.meta.page', value: 1 }
		]);
		expect(moreFields).toBe(0);
		const many = Object.fromEntries(
			Array.from({ length: 60 }, (_, i) => [`k${i}`, i])
		);
		expect(documentReport(many, auiOf({}), FORMAT).moreFields).toBe(10);
		const md = parseMarkdown('# Title\n\nSome text.\n');
		expect(documentReport(md, auiOf({}), FORMAT).fields).toEqual([]);
	});

	it('a figure says how many cells it leaves out, and keeps the decimals its column writes', () => {
		const { value, comments } = parseResponse(
			'item,amount\na,10.50\nb,12.25\nb,about 20\na,10.75\nc,\nc,N/A\nd,~3\n',
			'a.csv'
		);
		const [table] = reportOf(
			value,
			auiOf({
				$: { groupBy: 'item', measure: 'amount' },
				'$[].amount': { aggregate: 'sum' }
			}),
			FORMAT,
			comments
		);
		expect(table.totals).toEqual([
			{
				column: 'amount',
				label: 'Amount',
				aggregate: 'sum',
				value: 33.5,
				text: '33.50',
				leftOut: 2
			}
		]);
		const groups = table.groups!.list.map((g) => [g.label, g.measure]);
		expect(groups).toEqual([
			['a', { value: 21.25, text: '21.25' }],
			['b', { value: 12.25, text: '12.25', leftOut: 1 }],
			['c', expect.not.objectContaining({ leftOut: expect.anything() })],
			['d', expect.objectContaining({ leftOut: 1 })]
		]);
	});

	it('a total has the decimals of its most precise cell, not of its first', () => {
		const text = (aggregate: string) =>
			reportOf(
				[
					{ id: 1, amount: 1 },
					{ id: 2, amount: 2.375 },
					{ id: 3, amount: 0.5 }
				],
				auiOf({ '$[].amount': { aggregate } }),
				FORMAT
			)[0].totals[0].text;
		expect(text('sum')).toBe('3.875');
		expect(text('max')).toBe('2.375');
		// An average has one decimal more.
		expect(text('avg')).toBe('1.2917');
	});

	it('translations are listed with what they lack and get wrong, wherever they sit', () => {
		const ui = {
			en: { left: '{count} left', save: 'Save' },
			cs: { left: 'zbývá {cout}' }
		};
		const of = (value: unknown, options = {}) =>
			documentReport(value, auiOf(options), FORMAT).translations;
		expect(of({ version: 2, ui })).toMatchObject([
			{
				path: '$.ui',
				source: 'en',
				languages: [
					{ language: 'en', missing: 0, wrong: 0 },
					{ language: 'cs', missing: 1, wrong: 1 }
				],
				wrong: [{ key: 'left', language: 'cs' }]
			}
		]);
		expect(of(ui, { $: { sourceLanguage: 'cs' } })).toMatchObject([
			{ source: 'cs', wrong: [{ language: 'en' }] }
		]);
		expect(of({ rows: [1, 2] })).toBeUndefined();
	});

	it('counts the rows a filter the options set keeps, and totals those alone', () => {
		const [table] = report(
			[
				{ status: 'paid', amount: 10 },
				{ status: 'paid', amount: 15 },
				{ status: 'refunded', amount: 100 }
			],
			{ status: { filter: ['paid'] }, amount: { aggregate: 'sum' } }
		);
		expect(table).toMatchObject({
			items: 3,
			shown: 2,
			filters: [{ column: 'status', filter: ['paid'] }],
			totals: [
				{
					column: 'amount',
					label: 'Amount',
					aggregate: 'sum',
					value: 25,
					text: '25'
				}
			]
		});
	});

	it("gives a total over several currencies as each currency's, by its code", () => {
		const [table] = report(mixed, { amount: { aggregate: 'sum' } });
		expect(table.totals[0].value).toEqual({ CZK: 930, EUR: 70 });
		expect(squash(table.totals[0].text)).toBe('CZK 930.00 · €70.00');
	});

	it('groups as the options say, each group with its rows, its measure and its totals', () => {
		const [table] = report(mixed, {
			amount: { aggregate: 'sum' },
			$: { groupBy: 'city', measure: 'amount', chart: 'pie' }
		});
		const groups = table.groups!;
		expect(groups).toMatchObject({
			by: 'city',
			label: 'City',
			chart: 'pie',
			measure: 'amount'
		});
		expect(
			groups.list.map((g) => ({
				label: g.label,
				items: g.items,
				measure: g.measure.value,
				total: g.totals[0].value
			}))
		).toEqual([
			{
				label: 'Prague',
				items: 2,
				measure: { CZK: 900, EUR: 20 },
				total: { CZK: 900, EUR: 20 }
			},
			{
				label: 'Brno',
				items: 2,
				measure: { CZK: 30, EUR: 50 },
				total: { CZK: 30, EUR: 50 }
			}
		]);
	});

	it("measures groups in one currency's amounts alone, when the options name one", () => {
		const measure = { column: 'amount', currency: 'EUR' };
		const [table] = report(mixed, { $: { groupBy: 'city', measure } });
		expect(table.groups!.measure).toEqual(measure);
		expect(table.groups!.list.map((g) => g.measure)).toEqual(euroGroupMeasures);
	});

	it('measures groups by their count when the options name no measure', () => {
		const [table] = report(mixed, { $: { groupBy: 'city' } });
		expect(table.groups!.measure).toBe('count');
		expect(table.groups!.list.map((g) => g.measure)).toEqual([
			{ value: 2, text: '2' },
			{ value: 2, text: '2' }
		]);
	});

	it('groups a date column by the period the options set, in time order', () => {
		const [table] = report(
			[
				{ date: '2025-05-20', units: 5 },
				{ date: '2025-01-10', units: 1 },
				{ date: '2025-02-11', units: 2 },
				{ date: '2025-11-03', units: 3 }
			],
			{ $: { groupBy: 'date', period: 'quarter', measure: 'units' } }
		);
		expect(table.groups!.period).toBe('quarter');
		expect(table.groups!.list.map((g) => [g.items, g.measure.value])).toEqual([
			[2, 3],
			[1, 5],
			[1, 3]
		]);
	});

	it('leaves out groups by a column the table lacks, and says so', () => {
		const [table] = report(mixed, { $: { groupBy: 'country' } });
		expect(table.groups).toBeUndefined();
		expect(table.warnings).toEqual([
			'groupBy: no column "country" in this table, so it does nothing.'
		]);
	});

	it('says why a groupBy on a column the `columns` option leaves out does nothing', () => {
		const rows = [
			{ when: 1, type: 'user' },
			{ when: 2, type: 'assistant' }
		];
		const [table] = report(rows, {
			$: { columns: ['when'], groupBy: 'type' }
		});
		expect(table.groups).toBeUndefined();
		expect(table.warnings).toEqual([
			'groupBy: the `columns` option leaves out "type", so the table isn\'t grouped.'
		]);
	});

	it('names each option whose column the table lacks, with the closest one', () => {
		const [table] = report(mixed, {
			$: {
				groupBy: 'currency',
				chart: 'bar',
				measure: 'amuont',
				sort: [{ by: 'amuont', dir: 'asc' }]
			}
		});
		expect(table.warnings).toEqual([
			'measure: no column "amuont" (did you mean "amount"?) in this table, so it does nothing.',
			'sort: no column "amuont" (did you mean "amount"?) in this table, so it does nothing.'
		]);
	});

	describe('tableWarningsOf, for the options a file sets for itself', () => {
		const warned = (value: unknown, aui: object, own = aui) =>
			tableWarningsOf(
				value,
				auiOf(aui),
				FORMAT,
				undefined,
				[],
				keysSet([auiOf(own)])
			);
		const orders = [
			{ id: 1, lines: [{ price: 5 }] },
			{ id: 2, lines: [{ price: 7, gift: true }] }
		];

		it('says it of a key by a name alone in a markdown document, as the file writes it', () => {
			const read = (...lists: object[]) =>
				parseResponse(
					lists
						.map((l) => `\`\`\`json\n${JSON.stringify(l)}\n\`\`\`\n`)
						.join('\n'),
					'a.md'
				).value;
			const list = {
				value: [
					{ a: 2, b: 'x' },
					{ a: 1, b: 'y' }
				]
			};
			const aui = { value: { groupBy: 'nada' } };
			expect(warned(read(list), aui)).toEqual([
				expect.stringMatching(/value: groupBy: no column "nada"/)
			]);
			expect(warned(read(list, list), aui)).toEqual([
				expect.stringMatching(
					/^value: groupBy: no column "nada" in any of its 2 tables/
				)
			]);
		});

		it('says a column no item has, and a field no list has', () => {
			expect(
				warned(orders, {
					$: {
						sort: [{ by: 'idd', dir: 'asc' }],
						compute: { total: 'sum(lines[].prce)' }
					}
				})
			).toEqual([
				'$: The formula of "total" reads no column "lines[].prce" (did you mean "lines[].price"?), so it gives nothing from it.',
				'$: sort: no column "idd" (did you mean "id"?) in this table, so it does nothing.'
			]);
		});

		it('says nothing of a column a folder’s aui file names, or one a formula adds', () => {
			const aui = {
				$: { groupBy: 'total', compute: { total: 'id * 2' }, split: 'nope' }
			};
			expect(warned(orders, aui, { $: { groupBy: 'total' } })).toEqual([]);
		});

		it('says nothing where another table of the same key has the column', () => {
			const shops = {
				orders: [
					{ id: 1, total: 5 },
					{ id: 2, total: 7 }
				],
				old: {
					orders: [
						{ id: 1, total: 5, note: 'x' },
						{ id: 2, total: 7 }
					]
				}
			};
			expect(warned(shops, { orders: { groupBy: 'note' } })).toEqual([]);
			// Neither table is the one meant: the key is, as the aui file has it.
			expect(warned(shops, { orders: { groupBy: 'nope' } })).toEqual([
				'orders: groupBy: no column "nope" (did you mean "note"?) in any of its 2 tables, so it does nothing.'
			]);
			expect(
				warned({ shop: shops.old }, { orders: { groupBy: 'nope' } })
			).toEqual([
				'$.shop.orders: groupBy: no column "nope" (did you mean "note"?) in this table, so it does nothing.'
			]);
		});
	});

	it('reports each table at the top of the nesting, by its path, not the tables inside its rows', () => {
		const tables = report({
			orders: [
				{ id: 1, lines: [{ sku: 'A' }, { sku: 'B' }] },
				{ id: 2, lines: [{ sku: 'C' }] }
			],
			customers: [
				{ name: 'Ann', city: 'Brno' },
				{ name: 'Bo', city: 'Praha' }
			]
		});
		expect(tables.map((t) => [t.path, t.items])).toEqual([
			['$.orders', 2],
			['$.customers', 2]
		]);
	});

	describe('a markdown file', () => {
		/** Holds blocks alike enough that the list of them would read as one table. */
		const md = parseMarkdown(
			[
				'# Tools',
				'',
				'```csv #tools',
				'name,kind,cost',
				'a,saw,10',
				'b,saw,5',
				'c,drill,7',
				'```',
				'',
				'```csv #people',
				'name',
				'Ann',
				'```',
				'',
				'## Sizes',
				'',
				'| size | count |',
				'|---|---|',
				'| S | 1 |',
				''
			].join('\n')
		);

		it('reports each table and data block as a table, by its name, with the options its name sets', () => {
			const tables = report(md, {
				'$.blocks.tools': { groupBy: 'kind' },
				'$.blocks.tools[].cost': { aggregate: 'sum' }
			});
			expect(tables.map((t) => [t.path, t.items])).toEqual([
				['$.blocks.tools', 3],
				['$.blocks.people', 1],
				['$.blocks["#sizes"]', 1]
			]);
			const [tools] = tables;
			expect(tools.totals.map((t) => t.value)).toEqual([22]);
			expect(
				tools.groups?.list.map((g) => [g.label, g.totals[0].value])
			).toEqual([
				['saw', 15],
				['drill', 7]
			]);
		});

		it('reports a block in a markdown file a block holds, by both names', () => {
			const outer = new MarkdownDoc(undefined, [
				{ kind: 'data', lang: 'md', name: 'notes', value: md }
			]);
			expect(report(outer).map((t) => t.path)).toEqual([
				'$.blocks.notes.blocks.tools',
				'$.blocks.notes.blocks.people',
				'$.blocks.notes.blocks["#sizes"]'
			]);
		});
	});

	it("carries the table's notes by item key", () => {
		const [table] = report(
			[
				{ id: 'E1', salary: 3000 },
				{ id: 'E2', salary: 3100 }
			],
			{ $: { notes: { E1: 'Test record.' } } }
		);
		expect(table.notes).toEqual({ E1: 'Test record.' });
	});
});

describe('formulaTrialOf', () => {
	it('lists the columns a formula can read as the page lists them: no .NET $id where $refs find it', () => {
		const dotnet = {
			$id: '1',
			$values: [
				{ $id: '2', name: 'Ann', boss: null },
				{ $id: '3', name: 'Bo', boss: { $ref: '2' } }
			]
		};
		const [trial] = formulaTrialOf('name', dotnet, {}, FORMAT);
		expect(trial.columns.map((c) => c.name)).toEqual(['name', 'boss']);
	});

	it('reads a column the compute option worked out as its formula gave it: a duration stays one', () => {
		const [trial] = formulaTrialOf(
			'gap > 5m',
			[
				{ at: '2026-12-01T10:00:00Z' },
				{ at: '2026-12-01T10:02:00Z' },
				{ at: '2026-12-01T10:10:00Z' }
			],
			auiOf({ $: { compute: { gap: 'since(at)' } } }),
			FORMAT
		);
		expect(trial.failures).toEqual([]);
		expect(trial.values.map((v) => v.value)).toEqual([null, false, true]);
		expect(trial.columns).toContainEqual({ name: 'gap', kind: 'duration' });
	});

	it('warns of a field no column has, with the closest column', () => {
		const [trial] = formulaTrialOf(
			'amount',
			[1, 2, 3, 4, 5, 6].map((Amount) => ({ Amount })),
			{},
			FORMAT
		);
		expect(trial.values.every((v) => v.value === null)).toBe(true);
		expect(trial.warnings).toEqual([
			'The formula reads no column "amount" (did you mean "Amount"?), so it gives nothing from it.'
		]);
	});
});

describe('reportOf on a formula that reads a field no column has', () => {
	it('warns of it, with the closest column', () => {
		const [table] = report(
			[1, 2, 3, 4, 5, 6].map((Amount) => ({ Amount })),
			{
				$: { compute: { double: 'amount * 2' } }
			}
		);
		expect(table.warnings).toEqual([
			'The formula of "double" reads no column "amount" (did you mean "Amount"?), so it gives nothing from it.'
		]);
	});
});

describe('a formula with a mistake', () => {
	const rows = [1, 2, 3].map((price) => ({ price, qty: price }));
	const options = {
		'$.orders': {
			compute: { half: 'price /', gone: 'cost * 2', fine: 'price * qty' },
			check: { qty: 'price ==' }
		}
	};

	it('is warned of by its name, as a field that isn’t there is, in the report and for an export', () => {
		const said = [
			expect.stringMatching(/"half"/),
			expect.stringMatching(/"gone" reads no column "cost"/),
			expect.stringMatching(/"qty"/)
		];
		const [table] = report({ orders: rows }, options);
		expect(table.warnings).toEqual(said);
		const exported = tableWarningsOf({ orders: rows }, auiOf(options), FORMAT);
		expect(exported).toEqual(table.warnings!.map((w) => `$.orders: ${w}`));
	});

	it('is none where every formula works', () => {
		const works = { $: { compute: { sum: 'price * qty' } } };
		expect(report(rows, works)[0].warnings).toBeUndefined();
		expect(tableWarningsOf(rows, auiOf(works), FORMAT)).toEqual([]);
	});
});

describe('a table of an object’s keys and values', () => {
	const oneRow = () =>
		parseMarkdown('# T\n\n```csv #one\nname,value\nbuild,12\n```\n');

	it('names the app’s own columns as such', () => {
		const [table] = report(oneRow());
		expect(table.path).toBe('$.blocks.one');
		expect(table.columns).toEqual([
			{ name: 'key', kind: 'text', made: true },
			{ name: 'value', kind: 'number', made: true }
		]);
		const [keyed] = report({ a: { p: 1 }, b: { p: 2 }, c: { p: 3 } });
		expect(keyed.columns).toEqual([
			{ name: 'key', kind: 'text', made: true },
			{ name: 'p', kind: 'number' }
		]);
	});

	it('offers none of them to a formula, which can’t read them', () => {
		const [trial] = formulaTrialOf('key', oneRow(), {}, FORMAT);
		expect(trial.columns).toEqual([]);
		expect(trial.unknown).toEqual([{ name: 'key' }]);
	});
});

describe('a column with a multiplier', () => {
	const rows = [
		{ team: 'a', sold: 10, price: 30, fee: 5, currency: 'EUR' },
		{ team: 'a', sold: 20, price: 40, fee: 6, currency: 'EUR' },
		{ team: 'b', sold: 5, price: 10, fee: 1, currency: 'EUR' }
	];
	const options = {
		$: {
			compute: { twice: 'sold * 2', left: 'price - fee' },
			groupBy: 'team',
			measure: 'sold'
		},
		sold: { multiplier: 1000, aggregate: 'sum' },
		price: { multiplier: 1000 },
		fee: { multiplier: 1000 },
		twice: { aggregate: 'sum' },
		left: { aggregate: 'sum', decimals: 1 },
		team: { aggregate: 'count' }
	};
	const figure = (value: unknown, text: string) =>
		expect.objectContaining({ value, text, multiplier: 1000 });

	it('is named beside each value the report gives of it, a formula’s column too', () => {
		const [table] = report(rows, options);
		expect(table.totals).toEqual([
			expect.not.objectContaining({ multiplier: 1000 }),
			figure(35, '35,000'),
			figure(70, '70,000'),
			figure(68, '€68,000.0')
		]);
		expect(table.groups?.list[0].measure).toEqual(figure(30, '30,000'));
		expect(table.groups?.list[0].totals[1]).toEqual(figure(30, '30,000'));
	});

	it('is kept by a formula tried on it', () => {
		const [trial] = formulaTrialOf(
			'sold + twice',
			rows,
			auiOf(options),
			FORMAT
		);
		expect(trial.multiplier).toBe(1000);
		expect(trial).not.toHaveProperty('kept');
		expect(
			formulaTrialOf('sold / twice', rows, auiOf(options), FORMAT)[0]
		).not.toHaveProperty('multiplier');
	});
});

describe('a formula that converts between units by hand', () => {
	const jobs = [
		[4000, 1000, 2, 3, 0.15],
		[1500, 500, 3, 5, 0.2],
		[9000, 2000, 1, 1, 0.1]
	].map(([wait, wait2, pause, plain, frac]) => ({
		wait,
		wait2,
		pause,
		plain,
		frac,
		start: '2026-03-01T10:00:00Z',
		end: '2026-03-01T10:00:05Z'
	}));
	const duration = (sourceUnit: string) => ({
		format: 'duration',
		sourceUnit
	});
	const options = {
		wait: duration('ms'),
		wait2: duration('ms'),
		pause: duration('s'),
		plain: { multiplier: 1000 },
		frac: { format: 'percent', sourceUnit: 'fraction' }
	};
	/** Gives how the largest of the column of \`formula\` shows. */
	const largest = (formula: string, name = 'c', own: object = {}) => {
		const [table] = report(jobs, {
			...options,
			$: { compute: { [name]: formula } },
			[name]: { aggregate: 'max', ...own }
		});
		return table.totals.find((t) => t.column === name)!.text;
	};

	it.each<[string, string, string?, object?]>([
		['wait / 1000', '9'],
		['wait / 1000', '9 s', 'waitSeconds'],
		['pause * 1000', '3,000'],
		['frac * 100', '20%', 'c', { format: 'percent' }],
		['plain * 1000', '5,000'],
		['wait / 1000 + pause', '10']
	])('leaves %s as written: %s', (formula, text, name, own) => {
		expect(largest(formula, name, own)).toBe(text);
	});

	it.each([
		['wait * 2', '18 s'],
		['wait + wait2', '11 s'],
		['plain * 2', '10,000']
	])(
		'keeps the unit where no step between units is written: %s',
		(formula, text) => {
			expect(largest(formula)).toBe(text);
		}
	);

	it.each([
		['(end - start) / wait', '3.333333'],
		['(end - start) / pause', '5,000'],
		['wait / wait2', '4.5'],
		['wait / pause', '9,000']
	])(
		'gives a plain number where a unit column divides: %s',
		(formula, text) => {
			expect(largest(formula)).toBe(text);
		}
	);

	it.each<[string, object, object]>([
		['wait + pause', {}, { value: 10_000, text: '10 s', unit: 'ms' }],
		[
			'wait + pause',
			{ sourceUnit: 's' },
			{ value: 10, text: '10 s', unit: 's' }
		],
		['frac + frac', {}, { value: 0.4, text: '40%', unit: 'fraction' }]
	])('names the unit of %s with %o', (formula, own, total) => {
		const [table] = report(jobs, {
			...options,
			$: { compute: { c: formula } },
			c: { aggregate: 'max', ...own }
		});
		expect(table.totals.find((t) => t.column === 'c')).toMatchObject(total);
	});

	it('names no unit where none is known', () => {
		const [table] = report(jobs, {
			...options,
			$: { compute: { c: 'wait / 1000' } },
			c: { aggregate: 'max' }
		});
		expect(table.totals.find((t) => t.column === 'c')).not.toHaveProperty(
			'unit'
		);
	});

	it('gives the plain number to a formula that reads it', () => {
		const [table] = report(jobs, {
			...options,
			$: {
				compute: { share: '(end - start) / wait', twice: 'share * 2' }
			},
			twice: { aggregate: 'max' }
		});
		expect(table.totals.find((t) => t.column === 'twice')!.text).toBe(
			largest('(end - start) / wait * 2')
		);
		expect(table.columns).toContainEqual({ name: 'share', kind: 'number' });
	});
});

describe('the time zone a table names', () => {
	/** Lists the zone each table names, in a report run in Tokyo. */
	const zone = (rows: object[], options: object) =>
		reportOf(rows, auiOf(options), {
			locale: 'en-US',
			timeZone: 'Asia/Tokyo'
		})[0].timeZone;
	const SOLD = [
		{
			at: '2026-12-31T20:00:00Z',
			day: '2026-12-31',
			local: '2026-12-31T20:00',
			price: 5
		},
		{
			at: '2026-06-01T08:00:00Z',
			day: '2026-06-01',
			local: '2026-06-01T08:00',
			price: 7
		}
	];
	const YEAR = { filter: { from: '2026-01-01', to: '2026-12-31' } };

	it.each([
		['a filter of days', { at: YEAR }],
		['a filter of weekdays', { at: { filter: { weekday: 5 } } }],
		['groups by period', { $: { groupBy: 'at', period: 'month' } }],
		['the last date', { at: { aggregate: 'max' } }],
		[
			'a total of a formula that takes the day',
			{ $: { compute: { m: 'month(at)' } }, m: { aggregate: 'sum' } }
		],
		[
			'a formula that reads such a one',
			{
				$: { compute: { m: 'month(at)', n: 'm * 2' } },
				n: { aggregate: 'sum' }
			}
		],
		[
			'a formula that reads today',
			{ $: { compute: { d: 'today() - day' } }, d: { aggregate: 'max' } }
		],
		['a check that takes the day', { $: { check: { price: 'month(at)' } } }]
	])('is said for %s', (_, options) => {
		expect(zone(SOLD, options)).toBe('Asia/Tokyo');
	});

	it.each([
		['nothing asked', {}],
		['a total of prices', { price: { aggregate: 'sum' } }],
		['a filter of days alone', { day: YEAR }],
		[
			'times without a zone',
			{ local: YEAR, $: { groupBy: 'local', period: 'month' } }
		],
		['how many dates there are', { at: { aggregate: 'count' } }],
		[
			'a formula no figure counts',
			{ $: { compute: { m: 'month(at)' } }, price: { aggregate: 'sum' } }
		]
	])('is left out for %s', (_, options) => {
		expect(zone(SOLD, options)).toBeUndefined();
	});

	it('is the computer’s own where none is given, and comes with what a formula tried gives', () => {
		const own = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		expect(
			reportOf(SOLD, auiOf({ at: YEAR }), { locale: 'en-US' })[0].timeZone
		).toBe(own);
		const tried = (formula: string) =>
			formulaTrialOf(
				formula,
				SOLD,
				{},
				{ locale: 'en-US', timeZone: 'Asia/Tokyo' }
			)[0];
		expect(tried('year(at)')).toMatchObject({ timeZone: 'Asia/Tokyo' });
		expect(tried('year(day)')).not.toHaveProperty('timeZone');
	});
});
