// Checks on random columns, whatever kinds their cells are, that figures add up: what a total counts and leaves out,
// alone, in groups and under a filter, and that the order of the rows changes nothing.
import { describe, expect, it } from 'vitest';
import {
	KINDS_WRITTEN,
	NAMES,
	pick,
	random,
	whole,
	WRITES,
	type Written
} from '@arbitrary-ui/core/infer/columns-testing';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { AGGREGATES } from '@arbitrary-ui/core/infer/table';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { reportOf } from './report';
import {
	barsOf,
	measuresOf,
	numberColumnsOf,
	pickedMeasure,
	sharesOf,
	type GroupChartInputs
} from './render/table/group-charts';
import { aggregatedColumns, groupedRows } from './render/table/table-figures';
import { settingsApart, TableState } from './render/table/table-state.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
type Item = Record<string, unknown>;
const report = (items: Item[], options: object) =>
	reportOf(items, parseAui(JSON.stringify(options)).auiOptions, FORMAT)[0];

/** Lists the kinds whose cells every total counts, by the kind of figure they add up to. */
const COUNTED: Partial<Record<Written, string>> = {
	number: 'number',
	decimal: 'number',
	code: 'number',
	digits: 'number',
	price: 'number',
	grouped: 'number',
	percent: 'percent',
	duration: 'span',
	clock: 'span'
};

/** Makes a column of one to three kinds, each part of the table its own mix. */
function mixed(seed: number): {
	items: Item[];
	c: string;
	kinds: Map<number, Written>;
} {
	const r = random(seed);
	const c = pick(r, NAMES);
	// `1:05:00` may be a time of day: only a name says it is a length.
	const written = KINDS_WRITTEN.filter((k) => k !== 'clock' || c === 'runtime');
	const own = Array.from({ length: whole(r, 1, 3) }, () => pick(r, written));
	const kinds = new Map<number, Written>();
	const items = Array.from({ length: whole(r, 6, 40) }, (_, id) => {
		const part = whole(r, 0, 2);
		const kind = r() < 0.7 ? own[part % own.length] : pick(r, own);
		kinds.set(id, kind);
		return { id, part: `p${part}`, [c]: WRITES[kind](r) };
	});
	return { items, c, kinds };
}

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const sum = (c: string) => ({ [c]: { aggregate: 'sum' } });

describe('a sum over a random column', () => {
	it('counts every cell of a part whose cells are all of one kind', () => {
		for (const seed of SEEDS.slice(0, 15)) {
			const { items, c, kinds } = mixed(seed);
			const whole = report(items, { $: { groupBy: 'part' }, ...sum(c) });
			const parts = [...new Set(items.map((x) => x.part as string))].map(
				(part) => ({
					rows: items.filter((x) => x.part === part),
					total: whole.groups!.list.find((g) => g.label === part)!.totals[0],
					filtered: report(items, { part: { filter: [part] }, ...sum(c) })
						.totals[0]
				})
			);
			for (const { rows, total, filtered } of parts) {
				const of = new Set(
					rows.map((x) => COUNTED[kinds.get(x.id as number)!])
				);
				const said = `seed ${seed}, ${c}: ${rows.map((x) => String(x[c])).join(' ')}`;
				// A group says what the same rows say alone.
				expect(total?.text, said).toBe(filtered?.text);
				expect(total?.leftOut, said).toBe(filtered?.leftOut);
				if (of.size !== 1 || of.has(undefined)) continue;
				expect(total, said).toBeDefined();
				expect(total.leftOut, said).toBeUndefined();
			}
		}
	});

	it('leaves out what it says: the cells counted alone give the same sum', () => {
		for (const seed of SEEDS) {
			const { items, c, kinds } = mixed(seed);
			const [total] = report(items, sum(c)).totals;
			if (!total) continue;
			// A word for no value is no cell left out.
			const filled = items.filter((x) => x[c] !== 'n/a').length;
			const by = new Map<string, Item[]>();
			for (const x of items) {
				const k = COUNTED[kinds.get(x.id as number)!];
				if (k) by.set(k, [...(by.get(k) ?? []), x]);
			}
			const most = Math.max(...[...by.values()].map((l) => l.length));
			// One item alone is no table, and a column of dates has no sum: its menu offers none.
			const dates = items.filter((x) => kinds.get(x.id as number) === 'date');
			const amounts = [...by.values()].flat().length;
			if (most < 2 || dates.length >= amounts) continue;
			expect(
				filled - (total.leftOut ?? 0),
				`seed ${seed} ${c}: ${items.map((x) => String(x[c])).join(' ')}`
			).toBe(most);
			const alone = [...by.values()]
				.filter((l) => l.length === most)
				.map((l) => report(l, sum(c)).totals[0]?.value);
			expect(alone, `seed ${seed}`).toContainEqual(total.value);
		}
	});

	it('a range filter and its rest hold every row, and it keeps each plain number in the range', () => {
		for (const seed of SEEDS) {
			const { items, c, kinds } = mixed(seed);
			const min = 100;
			const keeps = report(items, {
				[c]: { filter: { min } },
				id: { aggregate: 'count' }
			}).shown;
			const inRange = items.filter((x) => {
				const k = kinds.get(x.id as number)!;
				return (k === 'number' || k === 'decimal') && (x[c] as number) >= min;
			});
			expect(keeps, `seed ${seed}`).toBeGreaterThanOrEqual(inRange.length);
			if (inRange.length === items.length) expect(keeps).toBe(items.length);
			for (const x of inRange) {
				const last = report([...items.filter((y) => y !== x), x], {
					[c]: { filter: { min: x[c], max: x[c] } }
				});
				expect(last.shown, `seed ${seed}: ${String(x[c])}`).toBeGreaterThan(0);
				break;
			}
		}
	});
});

describe('the order of the rows changes no figure', () => {
	it.each(AGGREGATES)('%s', (aggregate) => {
		for (const seed of SEEDS) {
			const { items, c } = mixed(seed);
			const figure = (list: Item[]) => {
				const t = report(list, { [c]: { aggregate } }).totals[0];
				return t && [t.text, t.leftOut, t.unit];
			};
			const r = random(seed + 1);
			const order = new Map(items.map((x) => [x, r()]));
			const shuffled = items.toSorted((a, b) => order.get(a)! - order.get(b)!);
			expect(figure(shuffled), `seed ${seed}, ${c}`).toEqual(figure(items));
		}
	});
});

/** Reads what a cell counts by itself, by the way it is written: a percentage 20 for `20%`, a length its milliseconds. */
function ownNumber(kind: Written, v: unknown): number | undefined {
	const s = String(v);
	switch (COUNTED[kind]) {
		case 'percent':
			return parseInt(s, 10);
		case 'span': {
			if (kind === 'duration') return parseInt(s.slice(2), 10) * 60_000;
			const [h, m, sec] = s.split(':').map(Number);
			return ((h * 60 + m) * 60 + sec) * 1000;
		}
		case 'number':
			return Number(s.replace(',', ''));
		default:
			return undefined;
	}
}

describe('a range filter on a random column', () => {
	it('keeps each cell by its own number, whatever stands beside it', () => {
		for (const seed of SEEDS) {
			const { items, c, kinds } = mixed(seed);
			const numbers = items.map((x) =>
				ownNumber(kinds.get(x.id as number)!, x[c])
			);
			const filled = numbers.filter((n) => n !== undefined);
			if (!filled.length) continue;
			const r = random(seed + 3);
			const [min, max] = [pick(r, filled), pick(r, filled)].sort(
				(a, b) => a - b
			);
			const { shown } = report(items, { [c]: { filter: { min, max } } });
			const said = `seed ${seed}, ${c} from ${min} to ${max}`;
			expect(shown, said).toBe(
				filled.filter((n) => n >= min && n <= max).length
			);
		}
	});
});

describe('a chart of groups over a random column', () => {
	/** Builds what the page draws a chart from: `c` summed, by `part`. */
	function chartInputs(items: Item[], c: string, summed: boolean) {
		const rows: Row[] = items.map((cells, key) => ({ key, cells }));
		const { auiOptions } = parseAui(JSON.stringify(summed ? sum(c) : {}));
		const cm = new TableState({
			rows: () => rows,
			columns: () => Object.keys(items[0]).map(columnKey),
			options: () => undefined,
			path: () => [],
			settings: settingsApart({ auiOptions, format: FORMAT, ids: new Map() })
		}).columns;
		const group = columnKey('part');
		const i: GroupChartInputs = {
			group,
			rows,
			filtered: rows,
			columns: cm.columns,
			groups: groupedRows(
				rows,
				group,
				aggregatedColumns(cm.columns, cm.aggregateOf),
				undefined,
				FORMAT,
				undefined,
				cm.readsOf
			).rows,
			bucket: undefined,
			aggregateOf: cm.aggregateOf,
			labelOf: (x) => x,
			optionsOf: (x) => cm.columnOptions.get(x),
			mixedMoney: () => false,
			format: FORMAT,
			count: String
		};
		return i;
	}

	it('draws the sum of the cells it counts, and no value for a group with none', () => {
		let without = 0;
		for (const seed of SEEDS) {
			const { items, c, kinds } = mixed(seed);
			const i = chartInputs(items, c, true);
			const m = pickedMeasure(measuresOf(i, numberColumnsOf(i)), columnKey(c))!;
			const { stack, title } = barsOf(i, m, undefined, 'bar');
			const counts = { number: 0, span: 0, percent: 0 };
			for (const x of items) {
				const k = COUNTED[kinds.get(x.id as number)!];
				if (k) counts[k as keyof typeof counts]++;
			}
			const most = Math.max(...Object.values(counts));
			// The chart has one scale: the kind most cells have, numbers first where as many do.
			const kind = Object.keys(counts).find(
				(k) => counts[k as keyof typeof counts] === most
			);
			const dates = items.filter(
				(x) => kinds.get(x.id as number) === 'date'
			).length;
			if (!most || dates >= most) continue;
			const { groups } = report(items, {
				$: { groupBy: 'part', chart: 'bar', measure: c }
			});
			for (const bar of stack.bars) {
				const own = items
					.filter((x) => x.part === bar.label)
					.flatMap((x) => {
						const k = kinds.get(x.id as number)!;
						return COUNTED[k] === kind ? [ownNumber(k, x[c])!] : [];
					});
				const said = `seed ${seed}, ${c}, ${bar.label}: ${title}`;
				const { measure } = groups!.list.find((g) => g.label === bar.label)!;
				const slice = sharesOf(i, m).slices.find((s) => s.label === bar.label);
				if (own.length) {
					const total = own.reduce((a, b) => a + b, 0);
					expect(bar.total, said).toBeCloseTo(total, 6);
					expect(slice?.value, said).toBe(bar.total);
					expect(Number(measure.value), said).toBeCloseTo(total, 6);
				} else {
					without++;
					expect(bar.total, said).toBeNaN();
					expect(slice, said).toBeUndefined();
					expect(measure, said).toMatchObject({ value: null, text: '—' });
					expect(title, said).toContain(bar.label);
				}
			}
		}
		expect(without).toBeGreaterThan(5);
	});
});
