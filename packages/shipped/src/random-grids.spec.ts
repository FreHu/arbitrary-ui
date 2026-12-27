// Checks on random sheets, each cell under a number format of its own, that all that shows them agrees: the cells, the
// footer, the groups, their chart, `report`, the rows a query finds and a comparison of two versions.
import { parseAui, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { exportedPart, selectMatches } from '@arbitrary-ui/core/infer/as-shown';
import { pick, random, whole } from '@arbitrary-ui/core/infer/columns-testing';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import {
	book,
	shown,
	type Cell
} from '@arbitrary-ui/spreadsheets/infer/shown-testing';
import { plainPage } from '@arbitrary-ui/viewer/export/plain-page';
import {
	barsOf,
	measuresOf,
	numberColumnsOf,
	pickedMeasure,
	sharesOf,
	spreadChartOf
} from '@arbitrary-ui/viewer/render/table/group-charts';
import { chartInputsOf } from '@arbitrary-ui/viewer/group-charts-testing';
import { reportOf } from '@arbitrary-ui/viewer/report';
import { describe, expect, it } from 'vitest';
import './install-core';

const FORMAT = { locale: 'en-US', timeZone: 'UTC' };

const grouped = (n: number, decimals = 0) =>
	Math.abs(n).toLocaleString('en-US', {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals
	});
const minus = (n: number) => (n < 0 ? '-' : '');

/** Describes a number format: what its numbers count, and what Excel writes for one, written out here by hand. */
interface Format {
	code: string | undefined;
	kind: 'number' | '%' | '"%"' | 'bps';
	writes: (n: number) => string;
}

const FORMATS: Format[] = [
	{
		code: undefined,
		kind: 'number',
		writes: (n) => minus(n) + String(Math.abs(n))
	},
	{ code: '#,##0', kind: 'number', writes: (n) => minus(n) + grouped(n) },
	{ code: '(#,##0);(#,##0)', kind: 'number', writes: (n) => `(${grouped(n)})` },
	{
		code: '#,##0;(#,##0);"–"',
		kind: 'number',
		writes: (n) => {
			if (!n) return '–';
			return n < 0 ? `(${grouped(n)})` : grouped(n);
		}
	},
	{
		code: '+#,##0;-#,##0;0',
		kind: 'number',
		writes: (n) => (n > 0 ? '+' : minus(n)) + grouped(n)
	},
	{
		code: '#,##0.0,',
		kind: 'number',
		writes: (n) => minus(n) + grouped(n / 1000, 1)
	},
	{
		code: '0.0%',
		kind: '%',
		writes: (n) => `${minus(n)}${grouped(n * 100, 1)}%`
	},
	{
		code: '"▲"0.0%;"▼"0.0%',
		kind: '%',
		writes: (n) => `${n < 0 ? '▼' : '▲'}${grouped(n * 100, 1)}%`
	},
	{
		code: '0.0"%"',
		kind: '"%"',
		writes: (n) => `${minus(n)}${grouped(n, 1)}%`
	},
	{
		code: '0" bps"',
		kind: 'bps',
		writes: (n) => `${minus(n)}${Math.round(Math.abs(n))} bps`
	}
];

interface Item {
	part: string;
	value: number;
	format: Format;
	hidden: boolean;
}

/** Makes the items of a sheet: a value each under one of a few formats, which one part has more of than another. */
function items(seed: number): Item[] {
	const r = random(seed);
	const own = Array.from({ length: whole(r, 1, 3) }, () => pick(r, FORMATS));
	return Array.from({ length: whole(r, 6, 24) }, () => {
		const part = whole(r, 0, 2);
		const format = r() < 0.7 ? own[part % own.length] : pick(r, own);
		const n = whole(r, -400, 900);
		return {
			part: `p${part}`,
			value: format.kind === '%' ? n / 1000 : n,
			format,
			hidden: r() < 0.15
		};
	});
}

/** Builds the workbook of `list`: a table of items, or with a title above it a sheet shown as its grid. */
const sheetOf = (list: Item[], grid = false) =>
	book(
		{
			S: [
				...(grid ? [['Title'], null].map((x) => x ?? ['']) : []),
				['part', 'amount'],
				...list.map((x): Cell[] => [
					x.part,
					x.format.code ? [x.value, x.format.code] : [x.value]
				])
			]
		},
		{
			S: {
				hiddenRows: list.flatMap((x, i) =>
					x.hidden ? [i + (grid ? 4 : 2)] : []
				)
			}
		}
	);

const total = (list: Item[]) => list.reduce((sum, x) => sum + x.value, 0);

/** Finds the kind most of the items have; undefined where two have as many, which is anyone's. */
function kindOf(list: Item[]): Format['kind'] | undefined {
	const counts = new Map<Format['kind'], number>();
	for (const { format } of list)
		counts.set(format.kind, (counts.get(format.kind) ?? 0) + 1);
	const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
	return second?.[1] === first[1] ? undefined : first[0];
}

/** Lists the formats some cells have in turn, once each. */
const formatsOf = (list: Item[]) => new Set(list.map((x) => x.format));

/** Says what the total of `list`, all of one kind, has to read. */
function expectTotal(text: string | undefined, list: Item[], said: string) {
	const sum = total(list);
	const formats = [...formatsOf(list)];
	if (formats.length === 1 && formats[0].code) {
		// A sum lands on an even half now and then, which two writers round apart.
		expect(text, said).toBe(formats[0].writes(Number(sum.toPrecision(12))));
		return;
	}
	const [{ kind }] = formats;
	expect(text, said).not.toMatch(/[()▲▼+–]/);
	const shown = Number(text!.replace(/[^\d.-]/g, ''));
	expect(shown, said).toBeCloseTo(kind === '%' ? sum * 100 : sum, 1);
	expect(text!.replace(/[-\d.,]/g, '').trim(), said).toBe(
		{ number: '', '%': '%', '"%"': '%', bps: 'bps' }[kind]
	);
}

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const saying = (seed: number, list: Item[]) =>
	`seed ${seed}: ${list.map((x) => `${x.part} ${x.value} ${x.format.code}`).join(' | ')}`;

/** Lists the texts of the cells of a plain copy's tables, a row each. */
const cellsOf = (html: string) =>
	[...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
		[...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, x]) =>
			x.replace(/<[^>]*>/g, '')
		)
	);
const plain = (value: unknown, auiOptions: AuiOptions, under?: AuiOptions) =>
	plainPage({
		title: 'S',
		value,
		auiOptions,
		schemaOptions: under,
		format: FORMAT,
		theme: '',
		css: '',
		language: 'en'
	});
const optionsOf = (o: object) => parseAui(JSON.stringify(o)).auiOptions;

describe('random sheets', () => {
	it('show each cell as its format writes it, in a table, a grid and the rows a query finds', async () => {
		for (const seed of SEEDS) {
			const list = items(seed);
			const said = saying(seed, list);
			const expected = list.map((x) => x.format.writes(x.value));
			for (const grid of [false, true]) {
				const { texts } = await shown(sheetOf(list, grid));
				expect(
					texts('S')
						.slice(grid ? 3 : 0)
						.map((r) => r.at(-1)),
					said
				).toEqual(expected);
			}
			const read = await readFile(new File([sheetOf(list)], 'book.xlsx'));
			const part = list[0].part;
			const found = selectMatches(read.value, `$.S[?@.part=="${part}"]`, {});
			const matches = 'matches' in found ? found.matches : [];
			const page = exportedPart(read.value, {}, [], matches, read.auiOptions);
			const rows = cellsOf(plain(page.value, page.auiOptions, read.auiOptions));
			expect(
				rows.map((r) => r.at(-1)).filter((x) => x !== undefined),
				said
			).toEqual(
				list.flatMap((x, i) =>
					x.part === part
						? // One row alone shows as an object.
							[expected[i]]
						: []
				)
			);
		}
	});

	it('add up in the footer, in groups, in the chart of them and in report alike', async () => {
		let without = 0;
		for (const seed of SEEDS) {
			const list = items(seed);
			const said = saying(seed, list);
			const kind = kindOf(list);
			const { read, sheets } = await shown(sheetOf(list));
			const report = (o: object) =>
				reportOf(read.value, optionsOf(o), FORMAT, read.auiOptions).find(
					(t) => t.totals.length || t.groups
				)!;
			const sum = { amount: { aggregate: 'sum' } };
			if (kind) {
				const counted = list.filter((x) => x.format.kind === kind);
				const [footer] = report({ '$.S': {}, ...sum }).totals;
				expectTotal(footer.text, counted, said);
				expect(footer.value, said).toBeCloseTo(total(counted), 6);
				expect(footer.leftOut ?? 0, said).toBe(list.length - counted.length);
			}
			const { groups } = report({
				'$.S': { groupBy: 'part', chart: 'bar', measure: 'amount' },
				...sum
			});
			const i = chartInputsOf(
				sheets.S,
				{
					auiOptions: optionsOf(sum),
					schemaOptions: read.auiOptions,
					format: FORMAT
				},
				['S']
			);
			const m = pickedMeasure(
				measuresOf(i, numberColumnsOf(i)),
				columnKey('amount')
			)!;
			const drawn = barsOf(i, m, undefined, 'bar');
			const split = barsOf(i, m, columnKey('part'), 'bar');
			const spreads = spreadChartOf(i, m).groups;
			for (const part of new Set(list.map((x) => x.part))) {
				const own = list.filter((x) => x.part === part);
				const group = groups!.list.find((g) => g.label === part)!;
				const ownKind = kindOf(own);
				if (ownKind)
					expectTotal(
						group.totals[0].text,
						own.filter((x) => x.format.kind === ownKind),
						said
					);
				if (!kind) continue;
				// The chart has one scale: the kind most of all the rows have.
				const counted = own.filter((x) => x.format.kind === kind);
				const find = <T extends { label: string }>(all: T[]) =>
					all.find((x) => x.label === part);
				const bar = find(drawn.stack.bars)!;
				const slice = find(sharesOf(i, m).slices);
				if (counted.length) {
					expect(bar.total, said).toBeCloseTo(total(counted), 6);
					expect(slice?.value, said).toBe(bar.total);
					expect(find(split.stack.bars)!.total, said).toBeCloseTo(bar.total, 6);
					expect(find(spreads)?.spread.count, said).toBe(counted.length);
					expect(Number(group.measure.value), said).toBeCloseTo(bar.total, 6);
				} else {
					without++;
					expect(bar.total, said).toBeNaN();
					expect(find(split.stack.bars)!.total, said).toBeNaN();
					expect(slice, said).toBeUndefined();
					expect(find(spreads), said).toBeUndefined();
					expect(group.measure, said).toMatchObject({ value: null, text: '—' });
					expect(drawn.title, said).toContain(part);
				}
			}
		}
		expect(without).toBeGreaterThan(5);
	});

	it('compare as each version shows them, two values that look alike told apart', async () => {
		let alike = 0;
		for (const seed of SEEDS) {
			const before = items(seed);
			const r = random(seed + 1);
			const after = before.map((x) => ({
				...x,
				value:
					r() < 0.4
						? Number((x.value + pick(r, [0.0001, 40])).toFixed(6))
						: x.value
			}));
			const said = saying(seed, after);
			const files = await Promise.all(
				[before, after].map(async (list, n) => {
					const read = await readFile(
						new File([sheetOf(list)], `v${n + 1}.xlsx`)
					);
					return {
						name: read.name,
						text: read.decoded.text,
						auiOptions: read.auiOptions,
						fromBytes: true,
						...(read.leftOut && { notShown: read.leftOut })
					};
				})
			);
			const c = openTogether(files);
			const html = plainPage({
				title: 'S',
				value: parseJson(c.text),
				auiOptions: c.optionsIn('en'),
				schemaOptions: c.statedIn('en'),
				rulesFrom: c.rules,
				format: FORMAT,
				theme: '',
				css: '',
				language: 'en'
			});
			const shownTexts = cellsOf(html).flatMap((row) =>
				row.length === 3 && row[0].endsWith('amount') ? [row.slice(1)] : []
			);
			const expected = before.flatMap((x, i) => {
				const now = after[i];
				if (now.value === x.value) return [];
				const texts = [x, now].map((y) => y.format.writes(y.value));
				if (texts[0] !== texts[1]) return [texts];
				alike++;
				return [
					[x, now].map((y, n) => {
						const own = y.value.toLocaleString('en-US', {
							maximumFractionDigits: 20
						});
						return own === texts[n] ? own : `${texts[n]} · ${own}`;
					})
				];
			});
			if (expected.length && expected.length <= 100)
				expect(shownTexts, said).toEqual(expected);
			if (before.some((x) => x.hidden))
				expect(html, said).toContain('Hidden in Excel, shown here');
		}
		expect(alike).toBeGreaterThan(20);
	});
});
