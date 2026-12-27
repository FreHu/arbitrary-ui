import { describe, expect, it } from 'vitest';
import { detectShape, type Row } from './shape';
import { compareValues, columnReads, sortRows } from './table';

/** Sorts one comparison at a time, the order sortRows' ranked keys must match. */
function reference(rows: Row[], column: string, sign: 1 | -1): Row[] {
	const filled = rows.filter(
		(r) => !['', null, undefined].includes(r.cells[column] as never)
	);
	const empty = rows.filter((r) =>
		['', null, undefined].includes(r.cells[column] as never)
	);
	const index = new Map(rows.map((r, i) => [r, i]));
	filled.sort(
		(a, b) =>
			compareValues(a.cells[column], b.cells[column]) * sign
			|| index.get(a)! - index.get(b)!
	);
	return [...filled, ...empty];
}

const rowsOf = (values: unknown[]) => {
	const shape = detectShape(values.map((v, i) => ({ i, v })));
	if (shape.kind !== 'table') throw new Error(shape.kind);
	return shape.rows;
};

/** Draws seeded random numbers, so a failure repeats. */
function random(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

describe('sortRows', () => {
	it('sorts decimals written as text by their value, and versions as versions', () => {
		const sorted = (
			column: string,
			values: string[],
			format?: 'version' | 'text' | 'number'
		) =>
			sortRows(
				values.map((v, key) => ({ key, cells: { [column]: v } })),
				column,
				'asc',
				format || ['version', 'release'].includes(column)
					? columnReads([], column, { format })
					: {}
			).map((r) => r.cells[column]);
		expect(sorted('high', ['0.5', '0.25', '10.0'])).toEqual([
			'0.25',
			'0.5',
			'10.0'
		]);
		const versions = ['1.10', '1.9', '1.2'];
		expect(sorted('version', versions)).toEqual(['1.2', '1.9', '1.10']);
		expect(sorted('release', versions)).toEqual(['1.2', '1.9', '1.10']);
		expect(sorted('build', versions)).toEqual(['1.10', '1.2', '1.9']);
		expect(sorted('build', versions, 'version')).toEqual([
			'1.2',
			'1.9',
			'1.10'
		]);
		expect(sorted('build', versions, 'text')).toEqual(['1.2', '1.9', '1.10']);
		// One that is no number: the whole column goes by its text.
		expect(sorted('build', ['1.10', '1.9', 'next'])).toEqual([
			'1.9',
			'1.10',
			'next'
		]);
	});

	const r = random(7);
	const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
	const iso = () =>
		new Date(
			Date.UTC(
				2026,
				Math.floor(r() * 12),
				1 + Math.floor(r() * 28),
				Math.floor(r() * 24)
			)
		).toISOString();

	const columns: [string, () => unknown][] = [
		[
			'text with case, accents and numbers',
			() =>
				pick([
					'Žofie',
					'zofie',
					'Zofie',
					'Anna',
					'anna',
					'Ánna',
					'item 9',
					'item 10',
					'Item 2',
					'b',
					'B',
					'ß',
					'ss',
					''
				])
		],
		['one-shape timestamps', iso],
		[
			'timestamps with offsets and other shapes',
			() =>
				pick([
					iso(),
					iso().replace('Z', '+01:00'),
					iso().slice(0, 10),
					'2026-1-5'
				])
		],
		['ids of different lengths', () => `ORD-${Math.floor(r() * 2_000_000)}`],
		[
			'mixed: numbers, text, booleans, empties',
			() =>
				pick([
					Math.floor(r() * 100),
					'x',
					'X10',
					'x9',
					true,
					false,
					null,
					'',
					'1.5',
					2.5
				])
		]
	];

	it('sorts a column of ISO timestamps by when they happen, offsets and dates alone included', () => {
		const rows = rowsOf([
			'2026-03-01T10:00:00+01:00', // 09:00 UTC
			'2026-03-01T09:30:00Z',
			'2026-03-01',
			'2026-03-01T08:59:59.999-00:00',
			'2026-02-28T23:30:00-02:00' // 01:30 UTC on the 1st
		]);
		const asc = (r: Row[]) => r.map((x) => x.cells.v);
		expect(asc(sortRows(rows, 'v', 'asc', {}))).toEqual([
			'2026-03-01',
			'2026-02-28T23:30:00-02:00',
			'2026-03-01T08:59:59.999-00:00',
			'2026-03-01T10:00:00+01:00',
			'2026-03-01T09:30:00Z'
		]);
		expect(asc(sortRows(rows, 'v', 'desc', {}))[0]).toBe(
			'2026-03-01T09:30:00Z'
		);
	});

	it('one value that isn’t a timestamp keeps the column in text order', () => {
		const rows = rowsOf([
			'2026-03-01T10:00:00+01:00',
			'2026-03-01T09:30:00Z',
			'soon'
		]);
		expect(sortRows(rows, 'v', 'asc', {}).map((x) => x.cells.v)).toEqual([
			'2026-03-01T09:30:00Z',
			'2026-03-01T10:00:00+01:00',
			'soon'
		]);
	});

	it('money in several currencies sorts by currency, then by amount, in both directions', () => {
		const shape = detectShape([
			{ amount: 900, currency: 'CZK' },
			{ amount: 20, currency: 'EUR' },
			{ amount: 5, currency: 'USD' },
			{ amount: 300, currency: 'CZK' },
			{ amount: 50 },
			{ amount: 50, currency: 'EUR' }
		]);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		const of = (r: Row) => r.cells.currency as string | undefined;
		const keys = (dir: 'asc' | 'desc') =>
			sortRows(shape.rows, 'amount', dir, {}, of).map((r) => r.key);
		expect(keys('asc')).toEqual([3, 0, 1, 5, 2, 4]);
		expect(keys('desc')).toEqual([0, 3, 5, 1, 2, 4]);
		// Without the reader, the plain numbers as before.
		expect(sortRows(shape.rows, 'amount', 'asc', {}).map((r) => r.key)).toEqual(
			[2, 1, 4, 5, 3, 0]
		);
	});

	it('money objects sort by currency, then by amount', () => {
		const rows = rowsOf([
			{ amount: '24.90', currencyCode: 'EUR' },
			{ amount: '100.00', currencyCode: 'CZK' },
			{ amount: '3.00', currencyCode: 'EUR' }
		]);
		expect(sortRows(rows, 'v', 'desc', {}).map((x) => x.key)).toEqual([
			1, 0, 2
		]);
	});

	for (const [label, value] of columns)
		it(`orders ${label} as comparing one pair at a time does`, () => {
			const rows = rowsOf(Array.from({ length: 2000 }, value));
			for (const [dir, sign] of [
				['asc', 1],
				['desc', -1]
			] as const)
				expect(sortRows(rows, 'v', dir, {}).map((x) => x.key)).toEqual(
					reference(rows, 'v', sign).map((x) => x.key)
				);
		});

	it('orders Chinese names by pinyin when the data locale is Chinese', () => {
		const rows = rowsOf(['张三', '李四', '王五', '赵六', '陈七']);
		const names = (locale?: string) =>
			sortRows(rows, 'v', 'asc', {}, undefined, locale).map((r) => r.cells.v);
		expect(names('zh')).toEqual(['陈七', '李四', '王五', '张三', '赵六']);
		expect(names('en')).not.toEqual(names('zh'));
	});
});
