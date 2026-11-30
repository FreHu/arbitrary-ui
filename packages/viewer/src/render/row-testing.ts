import type { Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';

/** Holds the number and date format the chart specs read their text in. */
export const TEST_FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

/** Turns plain objects into table rows, keyed by place. */
export const rowsOf = (list: Record<string, unknown>[]): Row[] =>
	list.map((cells, key) => ({ key, cells }));

/** Holds sales by month and channel, where February's refunds net below zero (−8 + 3). */
export const salesWithRefunds = [
	{ date: '2026-01-05', channel: 'Shop', amount: 100 },
	{ date: '2026-01-05', channel: 'Refunds', amount: 2 },
	{ date: '2026-02-05', channel: 'Shop', amount: 100 },
	{ date: '2026-02-05', channel: 'Refunds', amount: -8 },
	{ date: '2026-02-05', channel: 'Refunds', amount: 3 },
	{ date: '2026-03-05', channel: 'Shop', amount: 100 },
	{ date: '2026-03-05', channel: 'Refunds', amount: 2 }
];
