// Lists the home page as a folder table's rows: the app's own tiles (the examples, Open folder,
// Open files…), then each folder and file the reader opened. A tile is keyed by what it opens, an
// opened entry by its id, so two folders of the same name are two tiles; the names it shows come
// from the path column's `values` hint.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Hints } from '@arbitrary-ui/core/infer/hints';
import {
	fileTableHints,
	typeOf,
	type FileRow
} from '#web/workspace/listing.ts';
import type { Opened } from '#web/workspace/workspace.svelte.ts';

/** Keys the home page's own tiles. An opened entry's id is a UUID, never one of these. */
export const HOME_TILES = {
	examples: 'examples',
	openFiles: 'open-files',
	openFolder: 'open-folder'
} as const;

/** Lists the home page's tiles: Open folder only where the browser can keep a folder. */
export function homeRows(
	opened: readonly Opened[],
	canOpenFolder: boolean
): FileRow[] {
	const kind = (k: 'file' | 'folder') =>
		opened.filter((o) => o.entry.kind === k);
	return [
		{
			key: HOME_TILES.examples,
			path: HOME_TILES.examples,
			type: HOME_TILES.examples
		},
		...(canOpenFolder
			? [
					{
						key: HOME_TILES.openFolder,
						path: HOME_TILES.openFolder,
						type: HOME_TILES.openFolder
					}
				]
			: []),
		{
			key: HOME_TILES.openFiles,
			path: HOME_TILES.openFiles,
			type: HOME_TILES.openFiles
		},
		...kind('folder').map((o) => ({
			key: o.entry.id,
			path: o.entry.id,
			type: 'folder'
		})),
		...kind('file').map((o) => ({
			key: o.entry.id,
			path: o.entry.id,
			type: typeOf(o.entry.name)
		}))
	];
}

/** Names an entry's tile: its name, and why the page can't read it yet where it can't. */
function tileName(o: Opened): string {
	const { name } = o.entry;
	if (o.gone) return t('folders.tileClosed', { name, state: 'gone' });
	if (o.failed) return t('folders.tileClosed', { name, state: 'failed' });
	if (o.access !== 'granted')
		return t('folders.tileClosed', { name, state: 'reconnect' });
	return name;
}

/** Sets how the home page shows: big icons, each named as the reader knows it. */
export function homeHints(opened: readonly Opened[]): Hints {
	const hints = fileTableHints('large');
	return {
		...hints,
		path: {
			...hints.path,
			values: {
				[HOME_TILES.examples]: t('folders.examples'),
				[HOME_TILES.openFolder]: t('folders.openFolder'),
				[HOME_TILES.openFiles]: t('app.openFiles'),
				...Object.fromEntries(opened.map((o) => [o.entry.id, tileName(o)]))
			}
		}
	};
}
