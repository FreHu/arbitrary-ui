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

/**
 * Holds images' examples, each read when picked: an image or an animation in a category folder
 * beside this file, and a folder of images opened together (compared).
 */
export const imagesExamples = examplesFrom(
	{
		data: {},
		opened: import.meta.glob<string>(['./*/*.png', './*/*.gif'], {
			query: '?url',
			import: 'default'
		}),
		openedFolders: import.meta.glob<string>('./*/*/*.png', {
			query: '?url',
			import: 'default'
		})
	},
	{
		// One category with the music plugin's examples, in the order both lists give it.
		examples: { 'images-and-sound': IMAGES_AND_SOUND },
		after: { 'images-and-sound': 'markdown' }
	}
);
