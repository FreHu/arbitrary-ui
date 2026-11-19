import { readFileSync } from 'node:fs';
import { csv } from './text-formats.ts';

/** Names the 100k-row example, written by `npm run examples` and not committed. */
export const HUGE_TABLE = 'packages/examples/src/01-tables/07-huge-table.json';

export const loadHugeOrders = () =>
	JSON.parse(readFileSync(HUGE_TABLE, 'utf8')) as Record<string, unknown>[];

/** Makes `n` orders: `base` over and over, each with its own id and order number. */
export const repeatOrders = (base: Record<string, unknown>[], n: number) =>
	Array.from({ length: n }, (_, i) => ({
		...base[i % base.length],
		id: 100_000 + i,
		orderNumber: `ORD-${String(i).padStart(9, '0')}`
	}));

/** Orders as a CSV file writes them: a header of their keys, nested values as JSON. */
export function ordersCsv(rows: Record<string, unknown>[]): string {
	const keys = Object.keys(rows[0]);
	const text = (v: unknown) => {
		if (v == null) return '';
		if (typeof v === 'string') return v;
		return JSON.stringify(v);
	};
	return csv([keys, ...rows.map((r) => keys.map((k) => text(r[k])))]);
}
