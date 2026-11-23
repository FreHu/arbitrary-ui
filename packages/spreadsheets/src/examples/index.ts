import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Holds spreadsheets' examples: workbooks in the category folders beside this file, each read when picked. */
export const spreadsheetsExamples = examplesFrom({
	data: {},
	opened: import.meta.glob<string>('./*/*.xlsx', {
		query: '?url',
		import: 'default'
	})
});
