import { parquetWriteBuffer } from 'hyparquet-writer';

/** Writes a small Parquet file for specs: 50 rows of one text column, `city`, kept in a dictionary. */
export const citiesFile = () =>
	new Uint8Array(
		parquetWriteBuffer({
			columnData: [
				{
					name: 'city',
					data: Array.from({ length: 50 }, (_, i) => ['Brno', 'Wien'][i % 2]),
					type: 'STRING'
				}
			]
		})
	);
