import { examplesFrom } from '@arbitrary-ui/core/examples';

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
		examples: {
			images: [
				'comparing-settings-files',
				'landing-page-light-and-dark',
				'preview-following-the-cursor'
			]
		},
		after: { images: 'audio' }
	}
);
