import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
import { inPart, type Plugin } from '@arbitrary-ui/core/plugins';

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
			// A deck named `big…` opens in part, as a big Parquet file does, until asked for all of it.
			document: (name, bytes, _end, facts) =>
				/^big/.test(name) && !facts?.whole
					? inPart({ deck: name, part: true }, { shown: 1, total: 2 })
					: { deck: name, bytes: bytes.length },
			companion: {
				extension: '.notes',
				join: (doc, notes) => ({ ...doc, notes })
			},
			together: {
				rootOptions: { view: 'list' },
				label: (folder) => `Open the decks in “${folder}”`,
				title: () => 'Open them as one list'
			},
			// A slide a byte, read from its first line, for a folder's table.
			columns: {
				columns: [{ key: 'slides', label: () => 'Slides' }],
				read: async (file) => ({
					slides: (await textOfBlob(file.slice(0, 64))).split('\n')[0].length
				})
			}
		},
		{ extensions: ['.notes'], mime: 'text/plain' }
	]
};
