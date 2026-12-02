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
		blob: 'hi',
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
