import { describe, expect, it } from 'vitest';
import type { FieldOptions } from './aui';
import { columnType } from './column-type';
import { computeColumns } from './formula/table';
import { columnKey, type Row } from './shape';

const rowsOf = (...items: Record<string, unknown>[]): Row[] =>
	items.map((cells, key) => ({ key, cells }));
const unitOf = (
	name: string,
	cells: Record<string, unknown>,
	options?: FieldOptions
) => columnType(rowsOf(cells), name, options).unit;

describe('a name that ends in s', () => {
	it.each([
		['pause_s', { wait_ms: 4000, pause_s: 2 }],
		['pauseS', { waitMs: 4000, pauseS: 2 }],
		['pause_s', { 'Wait (ms)': 4000, pause_s: 2 }],
		['pause_s', { uptime_hours: 4, pause_s: 2 }]
	])('counts seconds beside a column of times: %s in %o', (name, cells) => {
		expect(unitOf(name, cells)).toBe('s');
	});

	it.each([
		['no other times', 'pause_s', { weight_kg: 4, pause_s: 2 }],
		['nothing before it', 's', { wait_ms: 4, s: 2 }],
		['sizes beside it', 'stock_s', { lead_days: 3, stock_s: 2, stock_m: 4 }],
		['a size', 'size_s', { wait_ms: 4, size_s: 2 }],
		['texts', 'grade_s', { wait_ms: 4, grade_s: 'A' }]
	])('states nothing with %s', (_, name, cells) => {
		expect(unitOf(name, cells)).toBeUndefined();
	});

	it('notes that the name said so, not a reader', () => {
		const cells = { wait_ms: 4, pause_s: 2 };
		const settled = (own?: FieldOptions) =>
			columnType(rowsOf(cells), 'pause_s', own).options?.settledBy;
		expect(settled()).toEqual({ format: 'name', sourceUnit: 'name' });
		expect(settled({ sourceUnit: 's' })).toBeUndefined();
	});

	it('leaves what the options say', () => {
		const cells = { wait_ms: 4, pause_s: 2 };
		expect(unitOf('pause_s', cells, { sourceUnit: 'min' })).toBe('min');
		expect(unitOf('pause_s', cells, { format: 'number' })).toBeUndefined();
	});

	it('converts in a formula', () => {
		const rows = rowsOf({ wait_ms: 4000, pause_s: 2 });
		const done = computeColumns(
			rows,
			['wait_ms', 'pause_s'].map(columnKey),
			{ x: 'wait_ms + pause_s' },
			() => undefined
		);
		expect(done.rows[0].cells.x).toBe(6000);
	});
});
