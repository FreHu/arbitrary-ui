import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Holds Parquet's examples: files in the category folders beside this file, each read when picked. */
export const parquetExamples = examplesFrom({
	data: {},
	opened: import.meta.glob<string>('./*/*.parquet', {
		query: '?url',
		import: 'default'
	})
});
