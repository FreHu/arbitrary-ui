import { examplesFrom } from '@arbitrary-ui/core/examples';

/**
 * Holds pictures' examples, each read when picked: a picture or an animation in a category folder
 * beside this file, and a folder of pictures opened together (compared).
 */
export const picturesExamples = examplesFrom(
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
			pictures: [
				'comparing-settings-files',
				'landing-page-light-and-dark',
				'preview-following-the-cursor'
			]
		},
		after: { pictures: 'audio' }
	}
);
