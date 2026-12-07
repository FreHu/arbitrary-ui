// Reads files pyarrow wrote (pyarrow/write.py), the writer most Parquet files come from: one per
// codec, and one as Parquet 1.0 with INT96 timestamps.
import { describe, expect, it } from 'vitest';
import { readParquet } from './table';

const files = import.meta.glob<string>('./pyarrow/*.parquet', {
	query: '?inline',
	import: 'default',
	eager: true
});

const bytes = async (url: string) =>
	new Uint8Array(await (await fetch(url)).arrayBuffer());

const ROWS = [
	{
		id: 1,
		name: 'Ada',
		city: 'Brno',
		price: 12.5,
		born: '1815-12-10',
		at_utc: '2026-01-02T03:04:05.000Z',
		at_local: '2026-01-02T03:04:05.000',
		tags: ['a', 'b'],
		addr: { street: 'Main', no: 1 },
		blob: '00ff',
		ratio: 0.5
	},
	{
		id: 2,
		city: 'Brno',
		price: 0.99,
		born: '1906-12-09',
		at_utc: '2026-01-02T03:04:05.000Z',
		at_local: '2026-01-02T03:04:05.000',
		tags: [],
		blob: '6869',
		ratio: 'NaN'
	},
	{
		name: 'Grace',
		city: 'Kosice',
		at_utc: '2026-01-02T03:04:05.000Z',
		at_local: '2026-01-02T03:04:05.000',
		addr: { street: 'Side', no: 2 },
		ratio: 'Infinity'
	}
];

describe('files pyarrow wrote', () => {
	it.each(['none', 'snappy', 'gzip', 'zstd', 'brotli', 'lz4'])(
		'reads every type the same with %s',
		async (codec) => {
			const { records } = await readParquet(
				await bytes(files[`./pyarrow/${codec}.parquet`])
			);
			expect(records).toEqual(ROWS);
		}
	);

	it('reads INT96 timestamps of Parquet 1.0 as instants: they have no wall-clock flag', async () => {
		const { records } = await readParquet(
			await bytes(files['./pyarrow/v1.parquet'])
		);
		expect(records.map((r) => r.at_local)).toEqual(
			Array(3).fill('2026-01-02T03:04:05.000Z')
		);
	});
});

describe('the columns, from the footer', () => {
	it('give each type, its empty values, its range, and a text column’s few values', async () => {
		const { summary } = await readParquet(
			await bytes(files['./pyarrow/zstd.parquet']),
			{ rowsFor: () => 0 }
		);
		const of = (c: string) => summary.find((s) => s.column === c);
		// An ID's range reads as its rows read it, as written: 1272, never 1,272.
		expect(of('id')).toEqual({
			column: 'id',
			type: 'INT64',
			empty: 1,
			min: '1',
			max: '2'
		});
		expect(of('city')).toMatchObject({
			type: 'STRING',
			distinct: 2,
			values: ['Brno', 'Kosice']
		});
		expect(of('price')).toMatchObject({ type: 'DECIMAL(10,2)', empty: 1 });
		expect(of('born')).toMatchObject({ type: 'DATE', min: '1815-12-10' });
		// A wall-clock time keeps no zone, as in the rows.
		expect(of('at_local')).toMatchObject({ min: '2026-01-02T03:04:05.000' });
		expect(of('tags')).toEqual({ column: 'tags', type: 'LIST' });
		expect(of('addr')).toEqual({ column: 'addr', type: 'STRUCT' });
		// Bytes that aren't text list no values, and their lowest and highest read as the rows do.
		expect(of('blob')).not.toHaveProperty('values');
		expect(of('blob')).toMatchObject({ min: '00ff', max: '6869' });
	});

	it('list no values where the writer gave up on the dictionary, and read none of it', async () => {
		const { summary } = await readParquet(
			await bytes(files['./pyarrow/gave-up.parquet']),
			{ rowsFor: () => 0 }
		);
		expect(summary.find((s) => s.column === 'city')).toMatchObject({
			distinct: 4,
			values: ['Brno', 'Kosice', 'Praha', 'Wien']
		});
		expect(summary.find((s) => s.column === 'note')).not.toHaveProperty(
			'distinct'
		);
	});
});
