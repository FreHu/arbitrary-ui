import { readFileSync } from 'node:fs';

/** The 100k-row example, written by `npm run examples` and not committed. */
export const HUGE_TABLE = 'packages/examples/src/01-tables/07-huge-table.json';

export const loadHugeOrders = () =>
	JSON.parse(readFileSync(HUGE_TABLE, 'utf8')) as Record<string, unknown>[];

/** `n` orders: `base` over and over, each with its own id and order number. */
export const repeatOrders = (base: Record<string, unknown>[], n: number) =>
	Array.from({ length: n }, (_, i) => ({
		...base[i % base.length],
		id: 100_000 + i,
		orderNumber: `ORD-${String(i).padStart(9, '0')}`
	}));
