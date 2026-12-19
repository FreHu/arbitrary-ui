import { readFile } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { describe, expect, it } from 'vitest';
import { parquetCore, WHOLE_UP_TO } from '../core';
import { sampleSize } from '@arbitrary-ui/core/infer/sample.svelte';
import { isParquet, plain, readParquet } from './table';

const orders = () =>
	new Uint8Array(
		parquetWriteBuffer({
			columnData: [
				{ name: 'id', data: ['SO-1', 'SO-2', 'SO-3'], type: 'STRING' },
				{ name: 'qty', data: [1, 2, null], type: 'INT32' },
				{ name: 'total', data: [10n, 2n ** 60n, 7n], type: 'INT64' },
				{ name: 'paid', data: [true, false, true], type: 'BOOLEAN' },
				{
					name: 'ordered',
					data: [
						new Date('2026-01-02T03:04:05.678Z'),
						new Date('2026-02-03T00:00:00Z'),
						null
					],
					type: 'TIMESTAMP'
				},
				{
					name: 'extra',
					data: [{ tags: ['a', 'b'] }, null, { tags: [] }],
					type: 'JSON'
				}
			]
		})
	);

describe('readParquet', () => {
	it('reads each row as a record, in the file’s column order', async () => {
		const { columns, records } = await readParquet(orders());
		expect(columns).toEqual(['id', 'qty', 'total', 'paid', 'ordered', 'extra']);
		expect(records[0]).toEqual({
			id: 'SO-1',
			qty: 1,
			total: 10,
			paid: true,
			ordered: '2026-01-02T03:04:05.678Z',
			extra: { tags: ['a', 'b'] }
		});
	});

	it('leaves a null out, as an empty CSV cell, and keeps an integer past 2^53 a BigInt', async () => {
		const { records } = await readParquet(orders());
		expect(records[1]).not.toHaveProperty('extra');
		expect(records[1].total).toBe(2n ** 60n);
		expect(records[2]).not.toHaveProperty('qty');
		expect(records[2]).not.toHaveProperty('ordered');
	});

	it('reads a file that sits inside a larger buffer', async () => {
		const file = orders();
		const padded = new Uint8Array(file.length + 8);
		padded.set(file, 4);
		const { records } = await readParquet(padded.subarray(4, 4 + file.length));
		expect(records).toHaveLength(3);
	});
});

describe('a column the reader can’t decode', () => {
	it('shows a BSON column as its bytes, and the rest of the file as usual', async () => {
		const bson = new Uint8Array([12, 0, 0, 0, 16, 97, 0, 1, 0, 0, 0, 0]);
		const file = new Uint8Array(
			parquetWriteBuffer({
				columnData: [
					{ name: 'id', data: [1] },
					{ name: 'doc', data: [bson] }
				],
				schema: [
					{ name: 'root', num_children: 2 },
					{ name: 'id', type: 'INT32', repetition_type: 'REQUIRED' },
					{
						name: 'doc',
						type: 'BYTE_ARRAY',
						repetition_type: 'OPTIONAL',
						converted_type: 'BSON',
						logical_type: { type: 'BSON' }
					}
				]
			})
		);
		const { records } = await readParquet(file);
		expect(records).toEqual([{ id: 1, doc: '0c0000001061000100000000' }]);
	});
});

/**
 * Writes a file with a VARIANT whose values are shredded into a `typed_value` of `typed`, as Spark
 * and Iceberg write them: the value sits in `typed_value`, `value` is null. The VARIANT sits in a
 * struct `row`: hyparquet-writer encodes a top-level VARIANT column's values itself, and would write
 * these three fields as one encoded object.
 */
function shreddedVariant(typed: object, values: (Uint8Array | bigint)[]) {
	// A variant metadata with an empty dictionary: version 1, no field names.
	const metadata = new Uint8Array([1, 0, 0]);
	return new Uint8Array(
		parquetWriteBuffer({
			columnData: [
				{
					name: 'row',
					data: values.map((typed_value) => ({
						var: { metadata, value: null, typed_value }
					}))
				}
			],
			schema: [
				{ name: 'root', num_children: 1 },
				{ name: 'row', repetition_type: 'REQUIRED', num_children: 1 },
				{
					name: 'var',
					repetition_type: 'OPTIONAL',
					num_children: 3,
					logical_type: { type: 'VARIANT', specification_version: 1 }
				},
				{ name: 'metadata', type: 'BYTE_ARRAY', repetition_type: 'REQUIRED' },
				{ name: 'value', type: 'BYTE_ARRAY', repetition_type: 'OPTIONAL' },
				{
					name: 'typed_value',
					type: 'BYTE_ARRAY',
					repetition_type: 'OPTIONAL',
					...typed
				}
			]
		})
	);
}

// hyparquet read these as variant-encoded bytes: a positive one as null, the rest threw
// (`patches/hyparquet+*.patch`, upstream hyparam/hyparquet#231).
describe('a shredded VARIANT', () => {
	it('reads a 16-byte decimal, positive or negative, as its number', async () => {
		const file = shreddedVariant(
			{
				converted_type: 'DECIMAL',
				scale: 9,
				precision: 38,
				logical_type: { type: 'DECIMAL', scale: 9, precision: 38 }
			},
			// Unscaled: hyparquet-writer writes a bigint as it is.
			[9876543210123456789n, -9876543210123456789n]
		);
		const { records } = await readParquet(file);
		expect(records).toEqual([
			{ row: { var: 9876543210.123457 } },
			{ row: { var: -9876543210.123457 } }
		]);
	});

	it('reads binary as its bytes', async () => {
		// Not UTF-8, so shown as hex rather than read as text.
		const file = shreddedVariant({}, [
			new Uint8Array([0xff, 0x00, 0x01, 0x02])
		]);
		const { records } = await readParquet(file);
		expect(records).toEqual([{ row: { var: 'ff000102' } }]);
	});
});

describe('plain', () => {
	it('turns bytes into hex, typed arrays into lists, infinities into text', () => {
		expect(plain(new Uint8Array([0, 255]))).toBe('00ff');
		expect(plain(new TextEncoder().encode('hi'))).toBe('hi');
		expect(plain(new Float32Array([1.5]))).toEqual([1.5]);
		expect(plain({ a: [Infinity, 1n] })).toEqual({ a: ['Infinity', 1] });
	});
});

describe('a .parquet file', () => {
	install(parquetCore);

	it('is told by its magic number', () => {
		expect(isParquet(orders())).toBe(true);
		expect(isParquet(new TextEncoder().encode('id,qty'))).toBe(false);
	});

	it('opens as its columns, then a table named after the file', async () => {
		const doc = (await readFile(new File([orders()], 'shop/orders.parquet')))
			.value as Record<string, unknown[]>;
		expect(Object.keys(doc)).toEqual(['columns', 'orders']);
		expect(doc.orders).toHaveLength(3);
		expect(doc.columns[0]).toMatchObject({ column: 'id', type: 'STRING' });
	});

	describe('past WHOLE_UP_TO rows', () => {
		const big = () =>
			new File(
				[
					parquetWriteBuffer({
						columnData: [
							{
								name: 'n',
								data: Array.from({ length: WHOLE_UP_TO + 1 }, (_, i) => i),
								type: 'INT32'
							}
						]
					})
				],
				'big.parquet'
			);

		it('opens as its first rows, saying how many of how many', async () => {
			const read = await readFile(big());
			const rows = (read.value as Record<string, unknown[]>).big;
			expect(rows).toHaveLength(sampleSize());
			expect(read.part).toEqual({
				shown: sampleSize(),
				total: WHOLE_UP_TO + 1
			});
			// The columns still describe every row: the footer covers the whole file.
			expect(
				(read.value as Record<string, unknown[]>).columns[0]
			).toMatchObject({ column: 'n', min: 0, max: WHOLE_UP_TO });
		});

		it('opens whole when asked', async () => {
			const read = await readFile(big(), undefined, undefined, { whole: true });
			expect((read.value as Record<string, unknown[]>).big).toHaveLength(
				WHOLE_UP_TO + 1
			);
			expect(read.part).toBeUndefined();
		});
	});
});
