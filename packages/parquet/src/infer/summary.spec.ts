import { parquetMetadata, snappyUncompress } from 'hyparquet';
import { describe, expect, it } from 'vitest';
import { citiesFile as file } from './parquet-testing';
import { codecs } from './codecs';
import { decompressor } from './dictionary';
import { columnSummary } from './summary';

describe('the columns of a file with a damaged dictionary', () => {
	it('leave out the column’s values rather than fail', () => {
		const bytes = file();
		const metadata = parquetMetadata(bytes.buffer);
		const damaged = bytes.slice();
		const at = Number(
			metadata.row_groups[0].columns[0].meta_data!.dictionary_page_offset
		);
		damaged.fill(0xff, at, at + 8);
		const [city] = columnSummary(
			metadata,
			damaged,
			[metadata.schema[1]],
			(_c, v) => v,
			decompressor(snappyUncompress, codecs)
		);
		expect(city).toMatchObject({ column: 'city', type: 'STRING' });
		expect(city).not.toHaveProperty('values');
	});
});
