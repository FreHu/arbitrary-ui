import type { Plugin } from '@arbitrary-ui/core/plugins';

/**
 * Defines a made-up plugin for the web app's specs: `.deck` files read from their bytes, a `.notes` file
 * of the same name joining one, several in a folder opened as one list. The specs check the
 * app's plumbing for any plugin's files, whichever plugins a build ships.
 */
export const decks: Plugin = {
	name: 'decks',
	files: [
		{
			extensions: ['.deck'],
			mime: 'application/octet-stream',
			document: (name, bytes) => ({ deck: name, bytes: bytes.length }),
			companion: {
				extension: '.notes',
				join: (doc, notes) => ({ ...doc, notes })
			},
			together: {
				hints: { view: 'list' },
				label: (folder) => `Open the decks in “${folder}”`,
				title: () => 'Open them as one list'
			}
		},
		{ extensions: ['.notes'], mime: 'text/plain' }
	]
};
