// Checks on random sheets, each cell under a number format of its own, that all that shows them agrees: the cells, the
// footer, the groups, their chart, `report`, the rows a query finds and a comparison of two versions.
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { exportedPart, selectMatches } from '@arbitrary-ui/core/infer/as-shown';
import {
	linearRandom as random,
	pick,
	whole
} from '@arbitrary-ui/core/infer/columns-testing';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { readAsShown } from '@arbitrary-ui/core/infer/shown-table';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import {
	book,
	shown,
	type Cell
} from '@arbitrary-ui/spreadsheets/infer/shown-testing';
import { plainPage } from '@arbitrary-ui/viewer/export/plain-page';
import { PLAIN_ROWS } from '@arbitrary-ui/viewer/export/plain-table';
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

/** Describes a number format: what its numbers count, and what it shows of one, written out here by hand. */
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
	{
		code: '(#,##0);(#,##0)',
		kind: 'number',
		writes: (n) => minus(n) + grouped(n)
	},
	{
		code: '#,##0;(#,##0);"–"',
		kind: 'number',
		writes: (n) => minus(n) + grouped(n)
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

/** Holds one random sheet: its name in the workbook and its items. */
interface Sheet {
	name: string;
	seed: number;
	list: Item[];
}

/** Lists the rows of a sheet, a title above them where it is to show as its grid. */
const rowsOf = (list: Item[], grid: boolean): Cell[][] => [
	...(grid ? [['Title'], ['']] : []),
	['part', 'amount'],
	...list.map((x): Cell[] => [
		x.part,
		x.format.code ? [x.value, x.format.code] : [x.value]
	])
];

/** Builds one workbook of the sheets: each a table, or with `grid` its grid too, under its name with a G. */
function workbookOf(sheets: readonly Sheet[], grid = false) {
	const all = sheets.flatMap(({ name, list }) =>
		(grid ? [false, true] : [false]).map((g) => ({
			name: g ? `G${name}` : name,
			rows: rowsOf(list, g),
			hiddenRows: list.flatMap((x, i) => (x.hidden ? [i + (g ? 4 : 2)] : []))
		}))
	);
	return book(
		Object.fromEntries(all.map((x) => [x.name, x.rows])),
		Object.fromEntries(
			all.map(({ name, hiddenRows }) => [name, { hiddenRows }])
		)
	);
}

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
/** Counts the sheets in one workbook, which is built, opened and reported on once: a slow machine still ends each test in time. */
const TOGETHER = 5;
const WORKBOOKS = Array.from({ length: SEEDS.length / TOGETHER }, (_, w) =>
	SEEDS.slice(w * TOGETHER, (w + 1) * TOGETHER).map((seed, i): Sheet => ({
		name: `S${i}`,
		seed,
		list: items(seed)
	}))
);
const each = it.each(
	WORKBOOKS.map((sheets, i) => ({ workbook: i + 1, sheets }))
);

const saying = ({ seed, list }: Pick<Sheet, 'seed' | 'list'>) =>
	`seed ${seed}: ${list.map((x) => `${x.part} ${x.value} ${x.format.code}`).join(' | ')}`;

/** Changes some values of a sheet for a later version of it, some of them by less than its format shows. */
function later({ seed, name, list }: Sheet): Sheet {
	const r = random(seed + 1);
	return {
		seed,
		name,
		list: list.map((x) => ({
			...x,
			value:
				r() < 0.4
					? Number((x.value + pick(r, [0.0001, 40])).toFixed(6))
					: x.value
		}))
	};
}

/** Lists the items whose value changed, as both versions show them. */
const changesOf = (before: Item[], after: Item[]) =>
	before.flatMap((x, i) =>
		after[i].value === x.value
			? []
			: [[x, after[i]].map((y) => ({ y, text: y.format.writes(y.value) }))]
	);

/** Lists the items of a part that a chart counts, of the kind most of all the sheet's have. */
const countedIn = (
	list: Item[],
	part: string,
	kind: Format['kind'] | undefined
) => list.filter((x) => x.part === part && x.format.kind === kind);

const partsOf = (list: Item[]) => new Set(list.map((x) => x.part));

/** Lists the texts of the cells of a plain copy's tables, a row each. */
const cellsOf = (html: string) =>
	[...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
		[...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, x]) =>
			x.replace(/<[^>]*>/g, '')
		)
	);
const optionsOf = (o: object) => parseAui(JSON.stringify(o)).auiOptions;

describe('random sheets', () => {
	it('hold what these checks are for: groups without a value to chart, changes that look alike', () => {
		const sheets = WORKBOOKS.flat();
		const without = sheets.flatMap(({ list }) => {
			const kind = kindOf(list);
			return kind
				? [...partsOf(list)].filter((p) => !countedIn(list, p, kind).length)
				: [];
		});
		const alike = sheets.flatMap((sheet) =>
			changesOf(sheet.list, later(sheet).list).filter(
				([a, b]) => a.text === b.text
			)
		);
		expect(without.length).toBeGreaterThan(5);
		expect(alike.length).toBeGreaterThan(20);
	});

	each(
		'show each cell as its format writes it, in a table, a grid and the rows a query finds, workbook $workbook',
		async ({ sheets }) => {
			const { read, texts } = await shown(workbookOf(sheets, true));
			for (const sheet of sheets) {
				const { name, list } = sheet;
				const said = saying(sheet);
				const expected = list.map((x) => x.format.writes(x.value));
				const amounts = (of: string) => texts(of).map((r) => r.at(-1));
				expect(amounts(name), said).toEqual(expected);
				expect(amounts(`G${name}`).slice(3), said).toEqual(expected);

				const { part } = list[0];
				const query = `$.${name}[?@.part=="${part}"]`;
				const found = selectMatches(read.value, query, {});
				const page = exportedPart(
					read.value,
					{},
					[],
					'matches' in found ? found.matches : [],
					read.auiOptions
				);
				const { doc, optionsAt } = readAsShown(
					page.value,
					page.auiOptions,
					read.auiOptions,
					page.path
				);
				// One row alone is no list, and keeps its place in the sheet.
				const rows = (Array.isArray(doc) ? doc : [doc]) as Record<
					string,
					unknown
				>[];
				const options = optionsAt([...(page.path ?? [0]), 'amount']);
				expect(
					rows.map(
						(r) => formatValue('amount', r.amount, r, FORMAT, options).text
					),
					said
				).toEqual(expected.filter((_, i) => list[i].part === part));
			}
		}
	);

	each(
		'add up in the footer, in groups, in the chart of them and in report alike, workbook $workbook',
		async ({ sheets }) => {
			const { read, sheets: rows } = await shown(workbookOf(sheets));
			const sum = { amount: { aggregate: 'sum' } };
			const tables = reportOf(
				read.value,
				optionsOf({
					...Object.fromEntries(
						sheets.map(({ name }) => [
							`$.${name}`,
							{ groupBy: 'part', chart: 'bar', measure: 'amount' }
						])
					),
					...sum
				}),
				FORMAT,
				read.auiOptions
			);
			for (const sheet of sheets) {
				const { name, list } = sheet;
				const said = saying(sheet);
				const kind = kindOf(list);
				const { totals, groups } = tables.find((t) => t.path === `$.${name}`)!;
				if (kind) {
					const counted = list.filter((x) => x.format.kind === kind);
					const [footer] = totals;
					expectTotal(footer.text, counted, said);
					expect(footer.value, said).toBeCloseTo(total(counted), 6);
					expect(footer.leftOut ?? 0, said).toBe(list.length - counted.length);
				}
				const i = chartInputsOf(
					rows[name],
					{
						auiOptions: optionsOf(sum),
						schemaOptions: read.auiOptions,
						format: FORMAT
					},
					[name]
				);
				const m = pickedMeasure(
					measuresOf(i, numberColumnsOf(i)),
					columnKey('amount')
				)!;
				const drawn = barsOf(i, m, undefined, 'bar');
				const split = barsOf(i, m, columnKey('part'), 'bar');
				const spreads = spreadChartOf(i, m).groups;
				const { slices } = sharesOf(i, m);
				for (const part of partsOf(list)) {
					const own = list.filter((x) => x.part === part);
					const group = groups!.list.find((g) => g.label === part)!;
					const ownKind = kindOf(own);
					if (ownKind)
						expectTotal(
							group.totals[0].text,
							countedIn(list, part, ownKind),
							said
						);
					if (!kind) continue;
					// The chart has one scale: the kind most of all the rows have.
					const counted = countedIn(list, part, kind);
					const find = <T extends { label: string }>(all: T[]) =>
						all.find((x) => x.label === part);
					const bar = find(drawn.stack.bars)!;
					const stacked = find(split.stack.bars)!.total;
					const slice = find(slices);
					if (counted.length) {
						expect(bar.total, said).toBeCloseTo(total(counted), 6);
						expect(slice?.value, said).toBe(bar.total);
						expect(stacked, said).toBeCloseTo(bar.total, 6);
						expect(find(spreads)?.spread.count, said).toBe(counted.length);
						expect(Number(group.measure.value), said).toBeCloseTo(bar.total, 6);
					} else {
						expect(bar.total, said).toBeNaN();
						expect(stacked, said).toBeNaN();
						expect(slice, said).toBeUndefined();
						expect(find(spreads), said).toBeUndefined();
						expect(group.measure, said).toMatchObject({
							value: null,
							text: '—'
						});
						expect(drawn.title, said).toContain(part);
					}
				}
			}
		}
	);

	each(
		'compare as each version shows them, two values that look alike told apart, workbook $workbook',
		async ({ sheets }) => {
			const after = sheets.map(later);
			const c = openTogether(
				await Promise.all(
					[sheets, after].map(async (version, n) => {
						const read = await readFile(
							new File([workbookOf(version)], `v${n + 1}.xlsx`)
						);
						return {
							name: read.name,
							text: read.decoded.text,
							auiOptions: read.auiOptions,
							fromBytes: true,
							...(read.leftOut && { notShown: read.leftOut })
						};
					})
				)
			);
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
			const expected = sheets.flatMap(({ list }, n) =>
				changesOf(list, after[n].list).map((sides) => {
					if (sides[0].text !== sides[1].text) return sides.map((x) => x.text);
					return sides.map(({ y, text }) => {
						const own = y.value.toLocaleString('en-US', {
							maximumFractionDigits: 20
						});
						return own === text ? own : `${text} · ${own}`;
					});
				})
			);
			// The plain copy lists no more.
			expect(expected.length).toBeLessThanOrEqual(PLAIN_ROWS);
			expect(
				cellsOf(html).flatMap((row) =>
					row.length === 3 && row[0].endsWith('amount') ? [row.slice(1)] : []
				),
				after.map(saying).join('\n')
			).toEqual(expected);
			if (sheets.some(({ list }) => list.some((x) => x.hidden)))
				expect(html).toContain('Hidden in Excel, shown here');
		}
	);
});
