// Changing a table's cells without drawing it: which cell Tab goes on to, and the row a long text opens.
import { describe, expect, it } from 'vitest';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import type { ValueEditing } from '../context';
import { CellEditing } from './cell-editing.svelte';
import { PinOffsets } from './pins.svelte';
import type { FieldClose } from './row-commands';
import { RowSelection } from './selection.svelte';
import { TableCells } from './table-cells.svelte';
import { settingsApart, TableState } from './table-state.svelte';

/** Builds the editing of a table of `data`, whose text holds what the data does. */
function editingOf(data: Record<string, unknown>[], $: AuiOptions['$'] = {}) {
	const written = (path: Path) => {
		const v = valueAt(data, path);
		return typeof v === 'string' ? v : stringify(v ?? '');
	};
	const edit = {
		on: true,
		written,
		refused: () => undefined,
		write: () => Promise.resolve(undefined),
		now: (path: Path) => path,
		started: () => edit as unknown as ValueEditing
	};
	const settings = {
		...settingsApart({
			auiOptions: { $ },
			format: { locale: 'en-US', timeZone: 'UTC' },
			ids: new Map()
		}),
		edit: edit as unknown as ValueEditing
	};
	const rows = data.map((cells, key) => ({ key, cells }));
	const state = new TableState({
		rows: () => rows,
		columns: () => Object.keys(data[0]).map(columnKey),
		options: () => $,
		path: () => [],
		settings
	});
	const pins = new PinOffsets(
		() => false,
		() => ({ last: undefined, firstEnd: undefined })
	);
	const cells = new TableCells({
		settings,
		columns: state.columns,
		rows: state.rows,
		pins: () => pins,
		path: () => [],
		pivot: () => false,
		placeOf: () => undefined,
		elsewhere: () => undefined,
		gathered: () => false,
		comparison: () => undefined,
		cellText: () => undefined,
		noteText: () => undefined
	});
	const navRows = () => state.columns.rows;
	const editing = new CellEditing({
		settings,
		columns: state.columns,
		cells,
		selection: new RowSelection({
			rows: navRows,
			lineOf: Number,
			pageSize: () => 25,
			showLine: () => undefined,
			box: () => undefined,
			columns: () => state.columns.columns
		}),
		path: () => [],
		navRows,
		grid: () => undefined,
		reveal: () => Promise.resolve(),
		ownRows: () => true,
		ownCells: () => true,
		keepShown: () => undefined,
		elsewhere: undefined,
		gathered: () => false
	});
	const at = () => editing.open && [editing.open.at, editing.open.edit.column];
	return {
		cells,
		editing,
		change: (row: number, column: string) =>
			editing.change(navRows()[row], columnKey(column)),
		/** Closes the field as its keys ask, and gives the cell whose field is open then. */
		go: (how: FieldClose) => {
			editing.close(how);
			return at();
		}
	};
}

describe('Tab', () => {
	it('goes past a yes or no, a list and a computed cell, over the row’s end and back', () => {
		const t = editingOf(
			[
				{ sku: 'A', sold: true, tags: ['x', 'y'], qty: 1 },
				{ sku: 'B', sold: false, tags: ['z', 'y'], qty: 2 }
			],
			{ compute: { double: 'qty * 2' } }
		);
		expect(t.change(0, 'sku')).toBe(true);
		expect(t.go('next')).toEqual([0, 'qty']);
		expect(t.go('next')).toEqual([1, 'sku']);
		expect(t.go('previous')).toEqual([0, 'qty']);
		expect(t.go('previous')).toEqual([0, 'sku']);
		expect(t.go('previous')).toBeUndefined();
	});
});

describe('a text with a line break', () => {
	it('opens the row below for its field, and gives back what was open there', () => {
		const t = editingOf([{ sku: 'A', note: 'one\ntwo', tags: [1, 2] }]);
		const [note, tags] = [columnKey('note'), columnKey('tags')];
		t.cells.expanded.set(0, tags);
		t.change(0, 'note');
		expect(t.editing.open?.edit.below).toBe(true);
		expect(t.cells.expanded.get(0)).toBe(note);
		t.go('stay');
		expect(t.cells.expanded.get(0)).toBe(tags);
		t.cells.expanded.delete(0);
		t.change(0, 'note');
		// Left by a click elsewhere, the rows stay where they are under the pointer.
		t.go('away');
		expect(t.cells.expanded.get(0)).toBe(note);
	});
});
