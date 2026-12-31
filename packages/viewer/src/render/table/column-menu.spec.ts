import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	columnKey,
	KEY_COLUMN,
	VALUE_COLUMN
} from '@arbitrary-ui/core/infer/shape';
import {
	DEFAULT_SAMPLE_SIZE,
	setSampleSize
} from '@arbitrary-ui/core/infer/sample.svelte';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
	chartItems,
	columnMenuItems,
	columnOffers,
	columnPanel,
	columnSections,
	filterFooter,
	moreItems,
	noteItems,
	ownsFieldOptions,
	valueNaming,
	type ColumnFacts
} from './column-menu';
import type { MenuItem } from '../menu';
import { columnItem, uniqueAmong } from './table-menu';
import type { ChartChoice } from './table-charts.svelte';

const PRICE = columnKey('price');
const RATE = columnKey('rate');
const nothing = () => {};
const choice = (
	kind: ChartChoice['kind'],
	label: string,
	shown = false
): ChartChoice => ({ kind, label, shown, toggle: nothing });

const facts = (over: Partial<ColumnFacts> = {}): ColumnFacts => ({
	kind: 'number',
	unique: false,
	amounts: true,
	date: false,
	...over
});

/** Lists each line's label, its options' labels after a colon: what the menu reads as. */
const lines = (items: MenuItem[]) =>
	items.flatMap((item) => {
		if (!('label' in item)) return [];
		const options = 'options' in item && item.options;
		return [
			options
				? `${item.label}: ${options.map((o) => o.label).join(', ')}`
				: item.label
		];
	});
const line = (items: MenuItem[], label: string) =>
	lines(items).find((l) => l.startsWith(`${label}:`) || l === label);

const charts = {
	histogramMenu: () => ({ shown: false, toggle: nothing }),
	graphMenu: () => ({ label: 'Graph: a → b', shown: false, toggle: nothing }),
	scatterMenu: () => ({ shown: false, toggle: nothing }),
	weekHoursMenu: () => ({ shown: false, toggle: nothing })
};

const sections = (over: Partial<Parameters<typeof columnSections>[0]> = {}) =>
	columnSections({
		column: PRICE,
		facts: facts(),
		groupable: true,
		pivot: false,
		filtered: false,
		fromFilter: false,
		filter: nothing,
		group: nothing,
		charts,
		objectLists: () => false,
		sort: {
			dir: undefined,
			sortedBy: undefined,
			inSort: false,
			set: nothing,
			add: nothing
		},
		total: {
			current: undefined,
			allowed: ['sum', 'count', 'distinct'],
			label: (fn) => fn,
			set: nothing
		},
		...over
	});

describe('columnOffers', () => {
	it('groups a unique column only by its dates', () => {
		expect(columnOffers(facts({ unique: true }), true).group).toBe(false);
		expect(columnOffers(facts({ unique: true, date: true }), true).group).toBe(
			true
		);
		expect(columnOffers(facts(), false).group).toBe(false);
	});

	it('charts amounts, not a unique identifier nor a comparison', () => {
		expect(columnOffers(facts(), true).charts).toBe(true);
		expect(columnOffers(facts({ kind: 'id', unique: true }), true).charts).toBe(
			false
		);
		expect(columnOffers(facts({ kind: 'id' }), true).charts).toBe(true);
		expect(columnOffers(facts({ amounts: false }), true).charts).toBe(false);
	});
});

describe('columnSections', () => {
	it("offers an amount column's charts, a graph, and grouping", () => {
		expect(line(sections(), t('menu.column'))).toBe(
			`${t('menu.column')}: ${[
				t('menu.filter'),
				t('menu.group'),
				t('menu.histogram'),
				t('menu.scatter'),
				'Graph: a → b'
			].join(', ')}`
		);
	});

	it('offers a date column the weekday × hour heatmap, not in a comparison', () => {
		const dates = facts({ amounts: false, date: true });
		const column = (over: Partial<Parameters<typeof columnSections>[0]>) =>
			line(sections({ facts: dates, ...over }), t('menu.column'));
		expect(column({})).toContain(t('menu.weekHours'));
		expect(column({ pivot: true })).not.toContain(t('menu.weekHours'));
		expect(line(sections(), t('menu.column'))).not.toContain(
			t('menu.weekHours')
		);
	});

	it('leaves Filter out from the filter itself, and the graph out of a comparison', () => {
		const column = line(
			sections({ fromFilter: true, pivot: true }),
			t('menu.column')
		);
		expect(column).not.toContain(t('menu.filter'));
		expect(column).not.toContain('Graph');
	});

	it('splits where the host can and the column holds lists of objects, not in a comparison', () => {
		const split = (over: Partial<Parameters<typeof columnSections>[0]>) =>
			line(sections({ split: nothing, ...over }), t('menu.column'))?.includes(
				t('table.splitItems')
			);
		expect(split({ objectLists: () => true })).toBe(true);
		expect(split({ objectLists: () => false })).toBe(false);
		expect(split({ objectLists: () => true, pivot: true })).toBe(false);
		expect(
			line(sections({ objectLists: () => true }), t('menu.column'))
		).not.toContain(t('table.splitItems'));
	});

	it('offers to sort by it next only while the rows are sorted by another column', () => {
		const thenBy = (sortedBy: string | undefined, inSort: boolean) =>
			line(
				sections({
					sort: { dir: undefined, set: nothing, add: nothing, sortedBy, inSort }
				}),
				t('menu.sort')
			)?.includes(t('menu.sortThenBy'));
		expect(thenBy('Name', false)).toBe(true);
		expect(thenBy('Name', true)).toBe(false);
		expect(thenBy(undefined, false)).toBe(false);
	});

	it("converts an amount column by the table's rate field, not the rate itself nor a conversion's result", () => {
		const rate = {
			field: RATE,
			label: 'Rate',
			currency: () => 'EUR',
			converted: false,
			current: undefined,
			set: nothing
		};
		const converts = (over: Partial<Parameters<typeof columnSections>[0]>) =>
			lines(sections(over)).includes(t('menu.dontConvert'));
		expect(converts({ rate })).toBe(true);
		expect(converts({})).toBe(false);
		expect(converts({ rate, column: RATE })).toBe(false);
		expect(converts({ rate: { ...rate, converted: true } })).toBe(false);
		expect(converts({ rate, facts: facts({ amounts: false }) })).toBe(false);
	});

	it('keeps the totals that mean something of a unique column, without Count and Distinct', () => {
		const total = (unique: boolean) =>
			line(sections({ facts: facts({ unique }) }), t('menu.total'));
		expect(total(false)).toBe(
			`${t('menu.total')}: ${t('menu.none')}, sum, count, distinct`
		);
		expect(total(true)).toBe(`${t('menu.total')}: ${t('menu.none')}, sum`);
	});
});

describe('columnMenuItems', () => {
	const menu = (over: Partial<Parameters<typeof columnMenuItems>[0]> = {}) =>
		columnMenuItems({
			cell: undefined,
			copy: { text: nothing, items: { copyAs: nothing, download: nothing } },
			toolbar: true,
			rows: {
				selecting: false,
				onselecting: nothing,
				maximized: false,
				onmaximized: nothing
			},
			columns: () => [{ label: 'Price', onclick: nothing }],
			...over
		});
	const heading = {
		label: 'Price',
		kind: 'number' as const,
		found: 'all' as const,
		rowCount: 12,
		count: String,
		header: {
			canHide: true,
			hide: nothing,
			pinned: undefined,
			pin: nothing,
			detail: undefined,
			setDetail: nothing
		},
		filter: undefined,
		compare: [],
		sections: [],
		notes: [],
		addable: []
	};

	it('names the column and what reading it found', () => {
		const items = menu({ heading });
		expect(items[0]).toMatchObject({
			title: 'Price',
			subtitle: `${t('value.fieldKind', { kind: 'number' })} · ${t('filter.allUnique', { n: '12', count: 12 })}`
		});
	});

	it('offers the column’s settings as the Column row’s last button', () => {
		const settings = vi.fn();
		const row = columnItem({ filtered: false, filter: vi.fn(), settings });
		const options = row && 'options' in row ? row.options : [];
		expect(options.at(-1)).toMatchObject({
			label: t('common.settings'),
			title: t('columnSettings.open')
		});
		options.at(-1)?.onclick();
		expect(settings).toHaveBeenCalled();
	});

	it('copies an object cell as JSON, and nothing off a heading', () => {
		const copy = vi.fn();
		const copyValue = (cell: unknown) => {
			const items = menu({
				cell,
				copy: { text: copy, items: { copyAs: nothing, download: nothing } }
			});
			const copyLine = items.find(
				(i) => 'label' in i && i.label === t('common.copy')
			);
			return copyLine && 'options' in copyLine ? copyLine.options : [];
		};
		copyValue({ a: 1 })[0].onclick();
		expect(copy).toHaveBeenCalledWith('{\n  "a": 1\n}');
		expect(copyValue(undefined).map((o) => o.label)).not.toContain(
			t('common.value')
		);
	});

	it("gives a small table's menu what its missing toolbar would", () => {
		const full = lines(menu({ code: nothing }));
		expect(full).not.toContain('Price');
		expect(full).not.toContain(t('menu.showAsCode'));
		const small = lines(menu({ toolbar: false, code: nothing }));
		expect(small).toContain('Price');
		expect(small).toContain(t('menu.showAsCode'));
		expect(small.some((l) => l.startsWith(`${t('common.items')}:`))).toBe(true);
	});
});

describe('filterFooter', () => {
	const footer = (over: Partial<Parameters<typeof filterFooter>[0]> = {}) =>
		filterFooter({
			facts: facts(),
			groupable: true,
			group: nothing,
			charts: () => [choice('histogram', 'Distribution of price')],
			chart: nothing,
			total: { current: undefined, allowed: ['count', 'sum'], set: nothing },
			more: nothing,
			...over
		});

	it('totals by sum when it can, else by the first a unique column has left', () => {
		const set = vi.fn();
		footer({
			total: { current: undefined, allowed: ['count', 'sum'], set }
		}).ontotal?.toggle();
		expect(set).toHaveBeenLastCalledWith('sum');
		footer({
			facts: facts({ unique: true }),
			total: { current: undefined, allowed: ['count', 'distinct', 'avg'], set }
		}).ontotal?.toggle();
		expect(set).toHaveBeenLastCalledWith('avg');
		footer({ total: { current: 'avg', allowed: [], set } }).ontotal?.toggle();
		expect(set).toHaveBeenLastCalledWith(null);
	});

	it('offers no total where none would say anything', () => {
		expect(
			footer({
				facts: facts({ unique: true }),
				total: { current: undefined, allowed: ['count'], set: nothing }
			}).ontotal
		).toBeUndefined();
	});

	it("opens the chart picker and groups as the column's menu does", () => {
		const open = vi.fn();
		footer({ chart: open }).onchart?.(10, 20);
		expect(open).toHaveBeenCalledWith(10, 20);
		expect(footer().ongroup).toBeDefined();
		const id = footer({ facts: facts({ kind: 'id', unique: true }) });
		expect(id.onchart).toBeUndefined();
		expect(id.ongroup).toBeUndefined();
	});

	it('offers Chart on a date column only where a chart is there to pick', () => {
		const dates = facts({ amounts: false, date: true });
		expect(footer({ facts: dates }).onchart).toBeDefined();
		expect(footer({ facts: dates, charts: () => [] }).onchart).toBeUndefined();
	});
});

describe('chartItems', () => {
	it('names each chart by its heading, checked while it shows', () => {
		const toggle = vi.fn();
		const items = chartItems([
			choice('scatter', 'Area against price', true),
			{ ...choice('histogram', 'Distribution of area'), toggle }
		]);
		expect(items).toMatchObject([
			{ label: 'Area against price', checked: true },
			{ label: 'Distribution of area', checked: false }
		]);
		(items[1] as { onclick: () => void }).onclick();
		expect(toggle).toHaveBeenCalled();
	});
});

describe('moreItems', () => {
	const more = (which: 'all' | 'code', over = {}) =>
		lines(
			moreItems(which, {
				selecting: false,
				setSelecting: nothing,
				summarizable: true,
				summarizing: false,
				toggleSummarizing: nothing,
				maximized: false,
				setMaximized: nothing,
				...over
			})
		);

	it("offers a small table's toolbar only the way to code", () => {
		expect(more('code')).toEqual([]);
		expect(more('code', { code: nothing })).toEqual([t('menu.showAsCode')]);
	});

	it('sums up the columns only of a table made from the data', () => {
		expect(more('all')).toContain(t('table.summarizeColumns'));
		expect(more('all', { summarizable: false })).not.toContain(
			t('table.summarizeColumns')
		);
		expect(more('all', { maximized: true })).toContain(t('table.restoreSize'));
	});

	it('opens Group by in place, first, where there is something in it', () => {
		const group = vi.fn();
		const items = moreItems('all', {
			groupBy: { columns: [{ key: PRICE, label: 'Price' }], group },
			selecting: false,
			setSelecting: nothing,
			summarizable: true,
			summarizing: false,
			toggleSummarizing: nothing,
			maximized: false,
			setMaximized: nothing
		});
		expect(items.slice(0, 2)).toMatchObject([
			{ group: t('menu.groupBy'), items: [{ label: 'Price' }] },
			{ separator: true }
		]);
		const byColumn = items[0] as { items: { onclick: () => void }[] };
		byColumn.items[0].onclick();
		expect(group).toHaveBeenCalledWith(PRICE);
		const none = moreItems('all', {
			groupBy: { columns: [], group },
			selecting: false,
			setSelecting: nothing,
			summarizable: true,
			summarizing: false,
			toggleSummarizing: nothing,
			maximized: false,
			setMaximized: nothing
		});
		expect(none[0]).toMatchObject({ label: t('table.selectItems') });
	});

	it("keeps a small table's toolbar to the way to code, with no Group", () => {
		expect(
			lines(
				moreItems('code', {
					groupBy: {
						columns: [{ key: PRICE, label: 'Price' }],
						group: nothing
					},
					code: nothing,
					selecting: false,
					setSelecting: nothing,
					summarizable: true,
					summarizing: false,
					toggleSummarizing: nothing,
					maximized: false,
					setMaximized: nothing
				})
			)
		).toEqual([t('menu.showAsCode')]);
	});
});

describe('noteItems', () => {
	const note = (over = {}) =>
		noteItems({
			keyed: true,
			onValue: true,
			valueNote: undefined,
			itemNote: 'checked',
			openValue: nothing,
			openItem: nothing,
			...over
		});

	it('takes a note on the value and on the item, marking the item noted', () => {
		const [item] = note();
		expect(item).toMatchObject({
			options: [
				{ label: t('notes.onThisValue'), checked: false },
				{ label: t('notes.onThisItem'), checked: true }
			]
		});
	});

	it("takes the item's alone on its key field, and says why a table without one takes none", () => {
		expect(note({ onValue: false })[0]).toMatchObject({
			options: [{ label: t('notes.onThisItem') }]
		});
		expect(noteItems({ keyed: false })[0]).toMatchObject({
			note: t('notes.noKey'),
			options: [{ disabled: true }]
		});
	});
});

describe('ownsFieldOptions', () => {
	const owns = (column = PRICE, over = {}) =>
		ownsFieldOptions(column, {
			pivot: false,
			groupable: true,
			added: false,
			converted: false,
			calculated: false,
			...over
		});

	it("sets a data column's options, not in a comparison or a grouped table", () => {
		expect(owns()).toBe(true);
		expect(owns(PRICE, { pivot: true })).toBe(false);
		expect(owns(PRICE, { groupable: false })).toBe(false);
	});

	it('has none for a column with no field of its own', () => {
		expect(owns(KEY_COLUMN)).toBe(false);
		expect(owns(VALUE_COLUMN)).toBe(false);
		expect(owns(PRICE, { added: true })).toBe(false);
		expect(owns(PRICE, { converted: true })).toBe(false);
		expect(owns(PRICE, { calculated: true })).toBe(false);
	});
});

describe('columnPanel', () => {
	const panel = (set?: () => void) =>
		columnPanel({
			column: PRICE,
			label: 'Price',
			kind: 'number',
			set,
			description: undefined,
			shows: [{ label: 'Format', onclick: nothing }],
			namesItems: { on: false, toggle: nothing }
		});

	it('names and describes the column, and lets it name the items, where its options can be set', () => {
		const set = vi.fn();
		const open = panel(set);
		expect(open.description?.value).toBe('');
		open.label?.set('');
		expect(set).toHaveBeenCalledWith('label', undefined);
		expect(open.sections.map((s) => s.heading)).toEqual([
			undefined,
			t('columnSettings.inTable')
		]);
	});

	it('shows how its values read alone where they cannot', () => {
		const closed = panel();
		expect(closed.label).toBeUndefined();
		expect(closed.description).toBeUndefined();
		expect(closed.sections.map((s) => s.heading)).toEqual([undefined]);
	});
});

describe('uniqueAmong', () => {
	it('reads again when the reader has a guess read more rows', () => {
		onTestFinished(() => setSampleSize(DEFAULT_SAMPLE_SIZE));
		const rows = ['a', 'b', 'c', 'a'].map((id, key) => ({
			key,
			cells: { id }
		}));
		const id = columnKey('id');
		setSampleSize(3);
		expect(uniqueAmong(rows, id)).toBe('first');
		setSampleSize(4);
		expect(uniqueAmong(rows, id)).toBe(false);
		expect(uniqueAmong(rows.slice(0, 3), id)).toBe('all');
	});
});

describe('valueNaming', () => {
	it('colors chips and yes/no marks only', () => {
		expect(valueNaming('chip', undefined, nothing).tones).toBe(true);
		expect(valueNaming('boolean', undefined, nothing).tones).toBe(true);
		expect(valueNaming('text', { format: 'chip' }, nothing).tones).toBe(true);
		expect(valueNaming('text', undefined, nothing).tones).toBe(false);
	});

	it('drops the values option once its last name goes', () => {
		const set = vi.fn();
		const naming = valueNaming('chip', { values: { P: 'Paid' } }, set);
		naming.rename('D', 'Due');
		expect(set).toHaveBeenLastCalledWith('values', { P: 'Paid', D: 'Due' });
		naming.rename('P', undefined);
		expect(set).toHaveBeenLastCalledWith('values', undefined);
	});
});
