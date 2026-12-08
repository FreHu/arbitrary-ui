import { examplesFrom } from '@arbitrary-ui/core/examples';

/** Orders the images and sound examples, both plugins' together: the other plugin's list says the same. */
const IMAGES_AND_SOUND = [
	'songs-and-notes',
	'claude-md-with-a-soundtrack',
	'sound-inside-json',
	'midi-song',
	'waveform-peaks',
	'landing-page-light-and-dark',
	'preview-following-the-cursor'
];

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
		folderAui: import.meta.glob<string>(['./aui.json', './*/aui.json'], {
			query: '?raw',
			import: 'default'
		})
	},
	{
		// One category with the images plugin's examples, in the order both lists give it.
		examples: { 'images-and-sound': IMAGES_AND_SOUND },
		after: { 'images-and-sound': 'markdown' }
	}
);
