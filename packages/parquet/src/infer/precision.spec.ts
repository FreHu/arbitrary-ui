// Checks that wide numbers keep every digit the file holds: a DECIMAL wider than a double, and integers past 2^53.
import { stringify } from '@arbitrary-ui/core/infer/json';
import { writtenAt } from '@arbitrary-ui/core/infer/values/written-digits';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { describe, expect, it } from 'vitest';
import { parquetCore } from '../core';
import { readParquet } from './table';

/** Writes one DECIMAL column `d` of the given physical type, from unscaled values. */
function decimalFile(
	type: 'BYTE_ARRAY' | 'FIXED_LEN_BYTE_ARRAY' | 'INT64',
	precision: number,
	scale: number,
	unscaled: (bigint | null)[]
) {
	return new Uint8Array(
		parquetWriteBuffer({
			columnData: [{ name: 'd', data: unscaled }],
			schema: [
				{ name: 'root', num_children: 1 },
				{
					name: 'd',
					type,
					...(type === 'FIXED_LEN_BYTE_ARRAY' && {
						type_length: precision > 20 ? 16 : 9
					}),
					repetition_type: 'OPTIONAL',
					converted_type: 'DECIMAL',
					scale,
					precision,
					logical_type: { type: 'DECIMAL', scale, precision }
				}
			]
		})
	);
}

describe('a DECIMAL wider than a double', () => {
	for (const type of ['FIXED_LEN_BYTE_ARRAY', 'BYTE_ARRAY'] as const) {
		it(`keeps every digit of a DECIMAL(38,9) in ${type}`, async () => {
			const { records } = await readParquet(
				decimalFile(type, 38, 9, [
					9876543210123456789n,
					-9876543210123456789n,
					null
				])
			);
			expect(records[0].d).toBe(9876543210.123457);
			expect(writtenAt(records[0], 'd')).toBe('9876543210.123456789');
			expect(writtenAt(records[1], 'd')).toBe('-9876543210.123456789');
			expect(records[2]).not.toHaveProperty('d');
		});

		it(`keeps every digit of a DECIMAL(20,2) in ${type}`, async () => {
			const { records } = await readParquet(
				decimalFile(type, 20, 2, [12345678901234567891n, 5n])
			);
			expect(writtenAt(records[0], 'd')).toBe('123456789012345678.91');
			// A value a double holds needs no written digits.
			expect(records[1].d).toBe(0.05);
			expect(writtenAt(records[1], 'd')).toBeUndefined();
		});
	}

	it('describes a DECIMAL in bytes by its lowest and highest number, not their bytes', async () => {
		const { summary } = await readParquet(
			decimalFile('BYTE_ARRAY', 20, 2, [-250n, 5n, 1999n])
		);
		expect(summary[0]).toMatchObject({ min: -2.5, max: 19.99 });
	});

	for (const type of ['FIXED_LEN_BYTE_ARRAY', 'BYTE_ARRAY'] as const)
		it(`describes a DECIMAL(38,9) in ${type} by its lowest and highest with every digit`, async () => {
			const { summary } = await readParquet(
				decimalFile(type, 38, 9, [
					9876543210123456789n,
					-9876543210123456789n,
					1n
				])
			);
			const [s] = summary;
			// As text where the rows show their numbers as written, else the double with its digits.
			expect(writtenAt(s, 'min') ?? s.min).toBe('-9876543210.123456789');
			expect(writtenAt(s, 'max') ?? s.max).toBe('9876543210.123456789');
		});

	it('writes every digit when the opened file is written out as JSON', async () => {
		install(parquetCore);
		const file = decimalFile('FIXED_LEN_BYTE_ARRAY', 38, 9, [
			9876543210123456789n
		]);
		const doc = (await readFile(new File([file], 'money.parquet'))).value;
		expect(stringify(doc)).toContain('"d":9876543210.123456789');
	});

	it('keeps every digit of a DECIMAL(18,4) in INT64', async () => {
		const { records } = await readParquet(
			decimalFile('INT64', 18, 4, [123456789012345678n])
		);
		expect(writtenAt(records[0], 'd')).toBe('12345678901234.5678');
	});
});

describe('an integer past 2^53', () => {
	it('comes as a BigInt, signed or unsigned, null or not', async () => {
		const file = new Uint8Array(
			parquetWriteBuffer({
				columnData: [
					{ name: 'i', data: [2n ** 62n + 1n, null, -(2n ** 62n) - 1n] },
					{ name: 'u', data: [2n ** 64n - 1n, null, 2n ** 63n + 1n] }
				],
				schema: [
					{ name: 'root', num_children: 2 },
					{ name: 'i', type: 'INT64', repetition_type: 'OPTIONAL' },
					{
						name: 'u',
						type: 'INT64',
						repetition_type: 'OPTIONAL',
						converted_type: 'UINT_64',
						logical_type: { type: 'INTEGER', bitWidth: 64, isSigned: false }
					}
				]
			})
		);
		const { records } = await readParquet(file);
		expect(records[0]).toEqual({ i: 2n ** 62n + 1n, u: 2n ** 64n - 1n });
		expect(records[2]).toEqual({ i: -(2n ** 62n) - 1n, u: 2n ** 63n + 1n });
	});
});
