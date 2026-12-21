import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Holds Parquet's examples: files in the category folders beside this file, each read when picked. */
export const parquetExamples = examplesFrom({
	data: import.meta.glob<string>('./*/*.md', {
		query: '?raw',
		import: 'default'
	}),
	// Holds the files a markdown page embeds, in the folder named as it: `awkward-parquet-types/`.
	beside: import.meta.glob<string>('./*/*/*', {
		query: '?url',
		import: 'default'
	}),
	opened: import.meta.glob<string>('./*/*.parquet', {
		query: '?url',
		import: 'default'
	})
});
