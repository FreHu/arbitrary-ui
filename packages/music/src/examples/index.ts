import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Music's examples: the category folders beside this file, each loaded when picked. */
export const musicExamples = examplesFrom({
	data: import.meta.glob<string>('./*/*.json', {
		query: '?raw',
		import: 'default'
	}),
	folderLabels: import.meta.glob<string>(['./labels.json', './*/labels.json'], {
		query: '?raw',
		import: 'default'
	})
});
