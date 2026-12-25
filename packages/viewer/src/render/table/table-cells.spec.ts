// What a table's data cell shows, decided without rendering it: the first of the cases that holds.
// TableView draws each case; the rendering specs (cell-text, long-cells, images) show them drawn.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	columnKey,
	KEY_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	DEFAULT_SAMPLE_SIZE,
	setSampleSize
} from '@arbitrary-ui/core/infer/sample.svelte';
import type { TreeNode } from '@arbitrary-ui/core/infer/shapes/tree';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import type { ColumnModel } from './column-model.svelte';
import type { RenderSettings } from '../context';
import type { PinOffsets } from './pins.svelte';
import type { RowView } from './row-view.svelte';
import { TableCells } from './table-cells.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const value = columnKey('value');

/** Makes the cells of a table whose first row holds `v` in its `value` column; `then` adds rows after it. */
function cellsOf(
	v: unknown,
	o: {
		pivot?: PivotKind;
		treeOn?: boolean;
		/** Says the row's text is missing in the column's language. */
		lacks?: boolean;
		listShown?: string;
		then?: unknown[];
	} = {}
) {
	const row: Row = { key: 0, cells: v === undefined ? {} : { value: v } };
	const cm: Partial<ColumnModel> = {
		rows: [
			row,
			...(o.then ?? []).map((x, i): Row => ({
				key: i + 1,
				cells: { value: x }
			}))
		],
		columns: [value],
		columnOptions: new Map<ColumnKey, FieldOptions>(),
		formatted: (c, x, cells) => formatValue(c, x, cells, FORMAT),
		listShown: () => o.listShown
	};
	const cells = new TableCells({
		settings: {
			format: FORMAT,
			root: undefined,
			ids: new Map()
		} as unknown as RenderSettings,
		columns: cm as ColumnModel,
		rows: {
			treeOn: !!o.treeOn,
			diffs: new Map([[0, new Set(o.lacks ? ['value'] : [])]])
		} as unknown as RowView,
		pins: () => ({}) as PinOffsets,
		path: () => [],
		pivot: () => o.pivot ?? false,
		placeOf: () => undefined,
		elsewhere: () => undefined,
		gathered: () => false,
		comparison: () => undefined,
		cellText: () => undefined,
		noteText: () => undefined
	});
	const line: TreeNode & { kind: 'leaf' } = {
		kind: 'leaf',
		row,
		depth: 0,
		label: []
	} as unknown as TreeNode & { kind: 'leaf' };
	return { cells, line, row };
}

const shows = (v: unknown, o?: Parameters<typeof cellsOf>[1]) => {
	const { cells, line } = cellsOf(v, o);
	return cells.cellShows(line, value).as;
};

describe('what a data cell shows', () => {
	it('shows a field the row lacks as absent, and as missing in a comparison', () => {
		expect(shows(undefined)).toBe('absent');
		expect(shows(undefined, { pivot: 'differs' })).toBe('missing');
		expect(shows(undefined, { pivot: 'missing', lacks: true })).toBe('missing');
	});

	it('shows a plural form a language doesn’t have as absent, not missing', () => {
		expect(shows(undefined, { pivot: 'missing' })).toBe('absent');
	});

	it('shows {} and [] as empty, with nothing to open', () => {
		expect(shows({})).toBe('empty');
		expect(shows([])).toBe('empty');
		const { cells, row } = cellsOf({});
		expect(cells.isComplex(row.cells[value], value)).toBe(false);
	});

	it('shows a plain value as a primitive', () => {
		expect(shows(42)).toBe('primitive');
		expect(shows('Prague')).toBe('primitive');
	});

	it('opens text too long for its column in the line below', () => {
		// Past core's limit of a few lines' worth (opensBelow); a sentence stays in the cell.
		expect(shows('A sentence that fits in a column.')).toBe('primitive');
		expect(shows('Words of prose, '.repeat(20))).toBe('long');
		// In between, its column's width says whether it is cut (clamped.ts).
		expect(shows('Words of prose, '.repeat(8))).toBe('text');
	});

	it('opens an object in the line below', () => {
		expect(shows({ name: 'Ann', city: 'Brno', age: 31 })).toBe('complex');
	});

	it('keeps a few short words in the cell, as a value', () => {
		expect(shows(['red', 'green'])).toBe('value');
	});

	it('writes a list the column joins as that list', () => {
		expect(shows([{ a: 1 }], { listShown: '1' })).toBe('complex');
		expect(shows(['a', 'b'], { listShown: 'a, b' })).toBe('list');
	});

	it("shows a tree's key column as the tree's key", () => {
		const { cells, line } = cellsOf('x', { treeOn: true });
		expect(cells.cellShows(line, KEY_COLUMN).as).toBe('treeKey');
	});
});

describe('opening cells', () => {
	it('opens one cell per row and closes it again', () => {
		const { cells, row } = cellsOf({ name: 'Ann', city: 'Brno', age: 31 });
		expect(cells.openColumn(row)).toBeUndefined();
		cells.toggle(row, value);
		expect(cells.cellOpen(row, value)).toBe(true);
		expect(cells.openColumn(row)).toBe(value);
		cells.toggle(row, value);
		expect(cells.openColumn(row)).toBeUndefined();
	});

	it('opens every cell of a column at once, and closes them when all are open', () => {
		const { cells, row } = cellsOf({ name: 'Ann', city: 'Brno', age: 31 });
		const all = cells.expandAll(value)!;
		expect(all.all).toBe(false);
		all.toggle();
		expect(cells.openColumn(row)).toBe(value);
		cells.expandAll(value)!.toggle();
		expect(cells.openColumn(row)).toBeUndefined();
	});

	it('offers no Expand all on a column with nothing to open, nor in a comparison', () => {
		expect(cellsOf(42).cells.expandAll(value)).toBeUndefined();
		expect(
			cellsOf({ a: 1, b: 2, c: 3 }, { pivot: 'differs' }).cells.expandAll(value)
		).toBeUndefined();
	});

	it('offers Expand all past the rows a guess reads, and says none only once it read them all', () => {
		setSampleSize(3);
		try {
			expect(
				cellsOf('paid', { then: ['paid', 'sent'] }).cells.expandAll(value)
			).toBeUndefined();
			const { cells } = cellsOf('paid', { then: ['paid', 'sent', { a: 1 }] });
			const all = cells.expandAll(value)!;
			expect(all.all).toBe(false);
			all.toggle();
			expect([...cells.expanded]).toEqual([[3, value]]);
		} finally {
			setSampleSize(DEFAULT_SAMPLE_SIZE);
		}
	});
});
