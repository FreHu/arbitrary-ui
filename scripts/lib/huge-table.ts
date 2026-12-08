import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { csv } from './text-formats.ts';

/** Names the 100k-row example, written by `npm run examples` and not committed. */
export const HUGE_TABLE = 'packages/examples/src/fixtures/huge-table.json';

export const loadHugeOrders = () =>
	JSON.parse(readFileSync(HUGE_TABLE, 'utf8')) as Record<string, unknown>[];

/** Makes `n` orders: `base` over and over, each with its own id and order number. */
export const repeatOrders = (base: Record<string, unknown>[], n: number) =>
	Array.from({ length: n }, (_, i) => ({
		...base[i % base.length],
		id: 100_000 + i,
		orderNumber: `ORD-${String(i).padStart(9, '0')}`
	}));

/** Holds the files the large-table scripts write: big tables, heap snapshots. */
export const MILLION_DIR = join(tmpdir(), 'arbitrary-ui-million');

/** Writes `n` orders as a JSON or CSV file in `dir` (MILLION_DIR unless given), returning its path. */
export function writeOrdersFile(
	n: number,
	format: 'json' | 'csv' = 'json',
	dir = MILLION_DIR
) {
	mkdirSync(dir, { recursive: true });
	const file = join(dir, `orders-${n}.${format}`);
	const rows = repeatOrders(loadHugeOrders(), n);
	writeFileSync(
		file,
		format === 'csv' ? ordersCsv(rows) : JSON.stringify(rows)
	);
	return file;
}

/** Writes orders as CSV: a header of their keys, nested values as JSON. */
export function ordersCsv(rows: Record<string, unknown>[]): string {
	const keys = Object.keys(rows[0]);
	const text = (v: unknown) => {
		if (v == null) return '';
		if (typeof v === 'string') return v;
		return JSON.stringify(v);
	};
	return csv([keys, ...rows.map((r) => keys.map((k) => text(r[k])))]);
}
