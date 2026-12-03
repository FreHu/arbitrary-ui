import { inPart, type Plugin } from '@arbitrary-ui/core/plugins';
import { sampleSize } from '@arbitrary-ui/core/infer/sample.svelte';
import { isParquet, readParquet } from './infer/table';
import { messages } from './i18n/index';
import { problemOf } from './infer/problem';

/**
 * Sets how many rows a file may hold to open whole. Past it, it opens as its first rows (as many as
 * a guess reads: sampleSize) until the reader asks for all: a million rows take seconds to read.
 */
export const WHOLE_UP_TO = 100_000;

/** Names the table after its file, without the extension: `orders.parquet` opens as `orders`. */
const tableName = (file: string) =>
	file.replace(/^.*[\\/]/, '').replace(/\.parquet$/i, '') || 'rows';

/** Holds Parquet's core half: what a host without the viewer needs, which is its file type. */
export const parquetCore = {
	name: 'parquet',
	messages,
	files: [
		{
			extensions: ['.parquet'],
			mime: 'application/vnd.apache.parquet',
			sniff: isParquet,
			// The columns first, from the footer: what people ask first, and there before the rows.
			document: async (name, bytes, _end, facts) => {
				// A file that fails says why in the reader's words, the library's message kept as detail.
				const t = await readParquet(bytes, {
					rowsFor: (total) =>
						facts?.whole || total <= WHOLE_UP_TO ? undefined : sampleSize()
				}).catch((e: unknown) => {
					throw problemOf(e, bytes);
				});
				const rows = tableName(name);
				const doc = {
					[rows === 'columns' ? 'parquet columns' : 'columns']: t.summary,
					[rows]: t.records
				};
				return t.records.length < t.total
					? inPart(doc, { shown: t.records.length, total: t.total })
					: doc;
			}
		}
	]
} satisfies Plugin;
