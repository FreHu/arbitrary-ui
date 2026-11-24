import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Holds music's examples: the category folders beside this file, each loaded when picked. */
export const musicExamples = examplesFrom(
	{
		data: import.meta.glob<string>(['./*/*.json', './*/*.md'], {
			query: '?raw',
			import: 'default'
		}),
		// Holds a music block's songs and lyrics, beside the markdown that names them.
		beside: import.meta.glob<string>(
			['./*/*/*.wav', './*/*/*.lrc', './*/*/*.frag'],
			{
				query: '?url',
				import: 'default'
			}
		),
		folderLabels: import.meta.glob<string>(
			['./labels.json', './*/labels.json'],
			{
				query: '?raw',
				import: 'default'
			}
		)
	},
	{
		examples: {
			audio: [
				'songs-and-notes',
				'claude-md-with-a-soundtrack',
				'audio',
				'waveform-peaks',
				'midi-song'
			]
		},
		after: { audio: 'comparisons' }
	}
);
