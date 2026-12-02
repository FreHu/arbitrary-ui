import type { Plugin } from '@arbitrary-ui/core/plugins';
import { isParquet, readParquet } from './infer/table';

/** Names the table after its file, without the extension: `orders.parquet` opens as `orders`. */
const tableName = (file: string) =>
	file.replace(/^.*[\\/]/, '').replace(/\.parquet$/i, '') || 'rows';

/** Holds Parquet's core half: what a host without the viewer needs, which is its file type. */
export const parquetCore = {
	name: 'parquet',
	files: [
		{
			extensions: ['.parquet'],
			mime: 'application/vnd.apache.parquet',
			sniff: isParquet,
			document: async (name, bytes) => ({
				[tableName(name)]: (await readParquet(bytes)).records
			})
		}
	]
} satisfies Plugin;
