// A table's state built without drawing it: its columns' options as shown, what the reader's choices
// do to them, and the rows its filters keep. TableView.svelte.spec.ts draws the same.
import { describe, expect, it, onTestFinished } from 'vitest';
import {
	resolveOptions,
	type AuiOptions,
	type FieldOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { valueKey } from '@arbitrary-ui/core/infer/filters';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	choiceEdits,
	shownOptions,
	ViewChoices
} from '../../document/view-choices.svelte';
import { settingsApart, TableState } from './table-state.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

/**
 * Builds the state of a table of `data` at `path` (the document's root by default), under `auiOptions` with the reader's
 * choices laid over them, as Preview lays them.
 */
function tableOf(
	data: Record<string, unknown>[],
	auiOptions: AuiOptions = {},
	o: {
		scope?: string;
		choices?: ViewChoices;
		format?: FormatOptions;
		path?: Path;
	} = {}
) {
	const rows: Row[] = data.map((cells, key) => ({ key, cells }));
	const choices = o.choices ?? new ViewChoices();
	const path = o.path ?? [];
	const settings = {
		...settingsApart({
			auiOptions,
			format: o.format ?? FORMAT,
			ids: new Map()
		}),
		choices,
		fileOptions: auiOptions,
		get auiOptions() {
			return shownOptions(
				auiOptions,
				choiceEdits(choices.list, { auiOptions })
			);
		}
	};
	return new TableState({
		rows: () => rows,
		columns: () => Object.keys(data[0]).map(columnKey),
		options: (): FieldOptions | undefined =>
			path.length
				? resolveOptions(settings.auiOptions, path)
				: settings.auiOptions.$,
		path: () => path,
		settings,
		scope: o.scope
	});
}

describe('a column that first fills far down the table', () => {
	it('is judged by where it fills: a status with the occasional long message is text', () => {
		const long =
			'failed: the card was declined by the issuing bank, try another';
		const t = tableOf(
			[...Array<string>(500).fill(''), 'paid', long].map((status, id) => ({
				id,
				status
			}))
		);
		expect(t.columns.mixedChips).toEqual(new Set(['status']));
		t.rows.dispose();
	});
});

describe('the page on show', () => {
	it('goes back to the first when a cell’s menu filters the rows', () => {
		const cities = ['Brno', 'Praha'];
		const t = tableOf(
			Array.from({ length: 200 }, (_, i) => ({ id: i, city: cities[i % 2] }))
		);
		const city = columnKey('city');
		const line = () => t.rows.filters.menuLine(city, 'Brno', {})!;
		for (const click of [
			() => line().cell!.only(),
			() => line().clear(),
			() => line().cell!.without()
		]) {
			t.rows.page = 2;
			click();
			expect(t.rows.page).toBe(0);
		}
		t.rows.dispose();
	});
});

describe('a table’s columns as shown', () => {
	it('settle a percent column on 0–100 by one value above 1', () => {
		const t = tableOf([
			{ host: 'a', cpuPercent: 0.4 },
			{ host: 'b', cpuPercent: 3 }
		]);
		expect(t.columns.columnOptions.get('cpuPercent')).toMatchObject({
			sourceUnit: 'percent'
		});
		expect(t.columns.formatted(columnKey('cpuPercent'), 0.4).text).toBe('0.4%');
	});

	it('read a computed span of two dates as a duration from milliseconds', () => {
		const t = tableOf(
			[
				{ start: '2026-01-01T10:00:00Z', end: '2026-01-01T11:30:00Z' },
				{ start: '2026-01-02T08:00:00Z', end: '2026-01-02T08:45:00Z' }
			],
			{ $: { compute: { took: 'end - start' } } }
		);
		expect(t.columns.columnOptions.get('took')).toMatchObject({
			format: 'duration',
			sourceUnit: 'ms'
		});
	});

	it('work formulas out for the day the format fixes, as an exported page does', () => {
		const t = tableOf(
			[{ at: '2026-12-20', due: '2026-12-22', late: '2026-12-01' }],
			{
				$: {
					compute: { day: 'today()', open: 'at < today()' },
					check: { due: 'today()', late: 'today()' }
				}
			},
			{
				format: {
					...FORMAT,
					clock: { today: '2026-12-22', now: '2026-12-22T13:00:00Z' }
				}
			}
		);
		expect(t.columns.computed?.rows[0].cells).toMatchObject({
			day: '2026-12-22',
			open: true
		});
		const wrong = (c: string) => t.columns.checked?.checks.get(c)?.differ.size;
		expect([wrong('due'), wrong('late')]).toEqual([0, 1]);
	});

	it('head a computed column with its name as written, a label over it winning', () => {
		const t = tableOf([{ lineCount: 2 }, { lineCount: 5 }], {
			$: {
				compute: {
					'Lines of several': 'lineCount * 2',
					'items in total': 'lineCount + 1',
					'not yet right': 'lineCount +'
				}
			},
			'items in total': { label: 'Items' }
		});
		const label = (c: string) => t.columns.labelOf(columnKey(c));
		expect(label('Lines of several')).toBe('Lines of several');
		expect(label('items in total')).toBe('Items');
		expect(label('not yet right')).toBe('not yet right');
		// An ordinary key still reads as a name.
		expect(label('lineCount')).toBe('Line Count');
	});

	it('start without a column empty in every item', () => {
		const t = tableOf([
			{ id: 1, note: null },
			{ id: 2, note: null }
		]);
		expect(t.columns.columns).toEqual(['id']);
	});
});

describe('the reader’s choices in a table', () => {
	const data = [
		{ id: 1, status: 'paid', amount: 10 },
		{ id: 2, status: 'refunded', amount: 15 }
	];

	it('hide a column and become an edit Save view writes', () => {
		const choices = new ViewChoices();
		const t = tableOf(data, {}, { choices });
		t.columns.setColumnOption(columnKey('status'), 'hidden', true);
		expect(t.columns.columns).toEqual(['id', 'amount']);
		expect(choices.list).toMatchObject([{ option: 'hidden', value: true }]);
	});

	it('stay apart in a grouped table, whose options aren’t the document’s to write', () => {
		const choices = new ViewChoices();
		const t = tableOf(data, {}, { choices, scope: 'grouped' });
		t.columns.setColumnOption(columnKey('status'), 'hidden', true);
		expect(t.columns.columns).toEqual(['id', 'amount']);
		expect(choices.list).toEqual([]);
	});
});

describe('what Save view writes of a click on the table', () => {
	const data = [
		{ id: 1, city: 'Brno', items: 3, customer: { name: 'Ann', tier: 'gold' } },
		{ id: 2, city: 'Vienna', items: 1, customer: { name: 'Ben', tier: 'new' } }
	];
	const [city, items, customer] = ['city', 'items', 'customer'].map(columnKey);
	/** Builds a table of `rows`, with the edits Save view would write, read when asked. */
	function clicked(
		rows: Record<string, unknown>[] = data,
		auiOptions: AuiOptions = {},
		path: Path = []
	) {
		const choices = new ViewChoices();
		const at = (path: Path) => tableOf(rows, auiOptions, { choices, path });
		const t = at(path);
		onTestFinished(() => t.rows.dispose());
		return { t, at, edits: () => choiceEdits(choices.list, { auiOptions }) };
	}

	it('a sort by several columns, as their list, each with its direction', () => {
		const { t, edits } = clicked();
		t.rows.toggleSort(city);
		for (const dir of ['asc', 'desc']) {
			t.rows.addSort(items);
			expect(edits()).toEqual([
				{
					pattern: '$',
					option: 'sort',
					value: [
						{ by: 'city', dir: 'asc' },
						{ by: 'items', dir }
					]
				}
			]);
		}
	});

	it('a column hidden or shown, as far as it differs from the rare-column rule', () => {
		// 60 rows, one with a note: rare, so hidden without a word from the options.
		const { t, edits } = clicked(
			Array.from({ length: 60 }, (_, i) => ({
				id: i,
				city: 'Brno',
				...(i === 0 && { note: 'fragile' })
			}))
		);
		const note = columnKey('note');
		const hidden = { pattern: '$[].city', option: 'hidden', value: true };
		expect(t.columns.columns).toEqual(['id', 'city']);
		t.columns.setHidden(city, true);
		t.columns.setHidden(note, false);
		expect(edits()).toEqual([
			hidden,
			{ pattern: '$[].note', option: 'hidden', value: false }
		]);
		// Hidden again, the note matches the rule: nothing to write.
		t.columns.setHidden(note, true);
		expect(edits()).toEqual([hidden]);
	});

	it('a pin, a field added as a column and a width, in the order they were made', () => {
		const { t, edits } = clicked();
		t.columns.setPin(customer, 'start');
		t.columns
			.addableFields(customer)
			.find((f) => f.label === 'Tier')!
			.toggle();
		t.columns.setColumnOption(city, 'width', 180);
		expect(edits()).toEqual([
			{ pattern: '$[].customer', option: 'pinned', value: 'start' },
			{ pattern: '$', option: 'columns', value: ['...', 'customer.tier'] },
			{ pattern: '$[].city', option: 'width', value: 180 }
		]);
	});

	it('a page size picked; the default is no option', () => {
		const { t, edits } = clicked(
			Array.from({ length: 200 }, (_, id) => ({ id }))
		);
		t.rows.pageSize = 100;
		expect(edits()).toEqual([{ pattern: '$', option: 'pageSize', value: 100 }]);
		t.rows.pageSize = 25;
		expect(edits()).toEqual([]);
	});

	it('nothing the options already say; an option turned off is taken off its key', () => {
		const { t, edits } = clicked(data, {
			$: { sort: [{ by: items, dir: 'asc' }] },
			city: { filter: ['Vienna'] }
		});
		expect(edits()).toEqual([]);
		// Ascending, the sort the options set: one click makes it descending.
		t.rows.toggleSort(items);
		t.rows.filters.set(city, undefined);
		expect(edits()).toEqual([
			{
				pattern: '$',
				option: 'sort',
				value: [{ by: 'items', dir: 'desc' }]
			},
			{ pattern: 'city', option: 'filter', value: undefined }
		]);
	});

	it('a table opened in a row, for every row’s, as they share one layout', () => {
		const { t, at, edits } = clicked(data, {}, [3, 'lines']);
		t.rows.toggleSort(items);
		t.columns.setHidden(city, true);
		expect(edits()).toEqual([
			{
				pattern: '$[].lines',
				option: 'sort',
				value: [{ by: 'items', dir: 'asc' }]
			},
			{ pattern: '$[].lines[].city', option: 'hidden', value: true }
		]);
		const other = at([7, 'lines']);
		expect(other.rows.sorted.map((r) => r.cells.items)).toEqual([1, 3]);
		expect(other.columns.columns).not.toContain('city');
		other.rows.dispose();
	});
});

describe('a control that takes back what it did', () => {
	const data = [
		{ id: 1, name: 'Ann', city: 'Brno', items: 3, note: 'x' },
		{ id: 2, name: 'Ben', city: 'Vienna', items: 1, note: 'y' }
	];
	const [id, name, city, items, note] = [
		'id',
		'name',
		'city',
		'items',
		'note'
	].map(columnKey);
	/** Builds the table under `auiOptions`, with the edits Save view would write, read when asked. */
	function under(auiOptions: AuiOptions) {
		const choices = new ViewChoices();
		const { columns, rows } = tableOf(data, auiOptions, { choices });
		return {
			columns,
			rows,
			edits: () => choiceEdits(choices.list, { auiOptions })
		};
	}

	it('a drag keeps a columns option without "..." without it: the columns left out stay out', () => {
		const t = under({ $: { columns: [name, city, items] } });
		t.columns.moveColumn(items, 0);
		expect(t.columns.columns).toEqual(['items', 'name', 'city']);
		expect(t.edits()).toEqual([
			{ pattern: '$', option: 'columns', value: ['items', 'name', 'city'] }
		]);
		t.columns.moveColumn(items, 2);
		expect(t.edits()).toEqual([]);
	});

	it('a drag keeps "..." in a columns option that has it, and adds it where the file sets none', () => {
		for (const $ of [{ columns: [name, columnKey('...')] }, {}]) {
			const t = under({ $ });
			t.columns.moveColumn(note, 0);
			expect(t.columns.columns[0]).toBe('note');
			expect(t.columns.columns).toHaveLength(5);
			expect((t.edits()[0].value as string[]).at(-1)).toBe('...');
		}
	});

	it('a drag keeps the columns the option names and this table lacks, each after its neighbour', () => {
		const t = under({
			$: { columns: [name, columnKey('phone'), city, items] }
		});
		t.columns.moveColumn(items, 0);
		expect(t.edits()[0].value).toEqual(['items', 'name', 'phone', 'city']);
	});

	it('a sort by another column, clicked away, gives the file’s sort back; the file’s own turns off', () => {
		const t = under({ $: { sort: [{ by: items, dir: 'desc' }] } });
		for (let i = 0; i < 3; i++) t.rows.toggleSort(name);
		expect(t.rows.sortKeys).toEqual([{ column: 'items', dir: 'desc' }]);
		expect(t.edits()).toEqual([]);
		t.rows.toggleSort(items);
		expect(t.rows.sortKeys).toEqual([]);
		expect(t.edits()).toEqual([
			{ pattern: '$', option: 'sort', value: undefined }
		]);
		t.rows.dispose();
	});

	it('cards turned on and off, and a column moved below and back, leave the file’s details as written', () => {
		const written: AuiOptions = {
			$: { cards: true },
			note: { detail: false },
			city: { detail: 'closed' }
		};
		const t = under(written);
		t.columns.setDetail(city, false);
		expect(t.columns.details).not.toContain('city');
		t.columns.setDetail(city, true);
		expect(t.columns.isClosedDetail(city)).toBe(true);
		expect(t.edits()).toEqual([]);
		t.columns.setDetail(note, true);
		expect(t.columns.cards).toBe(true);
		t.columns.setDetail(note, false);
		expect(t.columns.isDetail(note)).toBe(false);
		expect(t.edits()).toEqual([]);
	});

	it('a column’s line below the row starts closed, or in full, as the reader picks', () => {
		const t = under({ note: { detail: true }, city: { detail: 'closed' } });
		t.columns.setDetailLine(note, 'closed');
		expect(t.columns.isClosedDetail(note)).toBe(true);
		expect(t.edits()).toEqual([
			{ pattern: '$[].note', option: 'detail', value: 'closed' }
		]);
		// Another column moved below and back leaves it closed.
		t.columns.setDetail(name, true);
		t.columns.setDetail(name, false);
		expect(t.columns.isClosedDetail(note)).toBe(true);
		t.columns.setDetailLine(note, 'open');
		expect(t.edits()).toEqual([]);
		t.columns.setDetailLine(city, 'open');
		expect(t.columns.isDetail(city)).toBe(true);
		expect(t.columns.isClosedDetail(city)).toBe(false);
		expect(t.edits()).toEqual([
			{ pattern: '$[].city', option: 'detail', value: true }
		]);
		t.rows.dispose();
	});

	it('a line that starts closed stays so among cards', () => {
		const t = under({});
		t.columns.setDetailLine(note, 'closed');
		t.columns.setCards(true);
		expect(t.columns.cards).toBe(true);
		expect(t.columns.isClosedDetail(note)).toBe(true);
		t.columns.setCards(false);
		expect(t.columns.isClosedDetail(note)).toBe(true);
		expect(t.columns.isDetail(name)).toBe(false);
		t.rows.dispose();
	});

	it('a default the file writes out stays written once picked again: page size, hidden, dates', () => {
		const t = under({
			$: { pageSize: 25 },
			id: { hidden: false },
			name: { dateFormat: 'auto' }
		});
		t.rows.pageSize = 50;
		t.rows.pageSize = 25;
		t.columns.setHidden(id, true);
		t.columns.setHidden(id, false);
		t.columns.setDateFormat(name, 'iso');
		t.columns.setDateFormat(name, 'auto');
		expect(t.edits()).toEqual([]);
		t.rows.dispose();
	});

	it('a filter clicked on a bar twice gives the file’s filter back; the file’s own turns off', () => {
		const keep = (v: string) =>
			({ kind: 'values', keep: new Set([valueKey(v)]) }) as const;
		const t = under({ city: { filter: ['Brno'] } });
		t.rows.filters.toggle(city, keep('Vienna'));
		expect(t.edits()).toHaveLength(1);
		t.rows.filters.toggle(city, undefined);
		expect(t.rows.filtered).toHaveLength(1);
		expect(t.edits()).toEqual([]);
		t.rows.filters.toggle(city, undefined);
		expect(t.rows.filtered).toHaveLength(2);
		expect(t.edits()).toEqual([
			{ pattern: 'city', option: 'filter', value: undefined }
		]);
		t.rows.dispose();
	});
});

describe('the rows a table shows', () => {
	it('are those its options’ filters keep, and its totals count them alone', () => {
		const t = tableOf(
			[
				{ city: 'Brno', visits: 3 },
				{ city: 'Vienna', visits: 40 },
				{ city: 'Brno', visits: 4 }
			],
			{ city: { filter: ['Brno'] }, visits: { aggregate: 'max' } }
		);
		expect(t.rows.filtered).toHaveLength(2);
		expect(t.rows.totals?.[1]).toMatchObject({ fn: 'max', text: '4' });
	});

	it('are filtered by the text a cell of objects shows, with its options', () => {
		const customer = columnKey('customer');
		const orders = ['C-17', 'C-52', 'C-17'].map((id) => ({
			customer: { name: 'Ann Novak', id, city: 'Brno' }
		}));
		const under = (filter?: string[]) =>
			tableOf(orders, {
				customer: { title: 'id', ...(filter && { filter }) }
			}).rows;
		expect(under(['C-17']).filtered).toHaveLength(2);
		expect(under(['Ann Novak']).filtered).toHaveLength(0);
		const { filters } = under();
		filters.open(customer, 0, 0);
		expect(filters.choices?.values.map((v) => [v.key, v.count])).toEqual([
			['C-17', 2],
			['C-52', 1]
		]);
		const line = filters.menuLine(customer, orders[1].customer, orders[1]);
		expect(line?.cell?.value).toBe('C-52');
	});

	it('are found by what a nested value shows with its options, which a sort leaves as they are', () => {
		const choices = new ViewChoices();
		const t = tableOf(
			[
				{ n: 1, customer: { name: 'Ann', status: 'P' } },
				{ n: 2, customer: { name: 'Ben', status: 'R' } }
			],
			{ '$[].customer.status': { values: { P: 'Paid', R: 'Refunded' } } },
			{ choices }
		);
		t.rows.query = 'refund';
		t.rows.searchNow();
		expect(t.rows.filtered.map((r) => r.cells.n)).toEqual([2]);
		const options = t.columns.nestedOptions;
		t.rows.toggleSort(columnKey('n'));
		expect(t.columns.nestedOptions).toBe(options);
		t.rows.dispose();
	});

	it('are sorted by a column `columns` leaves out, a computed one too', () => {
		const t = tableOf(
			[
				{ test: 'a', status: 'passed', took: 3 },
				{ test: 'b', status: 'failed', took: 1 },
				{ test: 'c', status: 'passed', took: 2 }
			],
			{
				$: {
					compute: { rank: "status == 'failed' ? 0 : 1" },
					columns: [columnKey('test'), columnKey('status')],
					sort: [
						{ by: columnKey('rank'), dir: 'asc' },
						{ by: columnKey('took'), dir: 'desc' }
					]
				}
			}
		);
		expect(t.rows.sorted.map((r) => r.cells.test)).toEqual(['b', 'a', 'c']);
		t.rows.dispose();
	});
});
