// Lists the home page as a folder table's rows: each folder and file the reader opened, then the
// app's own tiles (the examples, Open folder, Open files…). A tile is keyed by what it opens, an
// opened entry by its id, so two folders of the same name are two tiles; the names it shows come
// from the path column's `values` hint. Its kind (homeKind) is what its tiles do.
import IconFolderOpen from '~icons/lucide/folder-open';
import IconX from '~icons/lucide/x';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Hints, Path } from '@arbitrary-ui/core/infer/hints';
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import type { RowCommand } from '@arbitrary-ui/viewer/render/row-commands';
import { fileTableHints, type FileRow } from '#web/workspace/listing.ts';
import { supported, type Opened } from '#web/workspace/workspace.svelte.ts';
import { whyClosed, type FolderKind, type KindHost } from './folder-kinds';
import { EXAMPLES_FOLDER, HOME_FOLDER, rowAt } from './folder-view';

/** Keys the home page's own tiles. An opened entry's id is a UUID, never one of these. */
export const HOME_TILES = {
	examples: 'examples',
	openFiles: 'open-files',
	openFolder: 'open-folder'
} as const;

/** Tells whether a home page row is one of the app's own tiles, not something the reader opened. */
export const isHomeTile = (row: { path?: unknown }) =>
	(Object.values(HOME_TILES) as unknown[]).includes(row.path);

/**
 * Lists the home page's tiles: what the reader opened, folders first, then the app's own (the
 * examples, Open folder only where the browser can keep a folder, Open files…), which the viewer
 * shows on a line of their own (isHomeTile).
 */
export function homeRows(
	opened: readonly Opened[],
	canOpenFolder: boolean
): FileRow[] {
	const kind = (k: 'file' | 'folder') =>
		opened.filter((o) => o.entry.kind === k);
	const tile = (key: string) => ({ key, path: key, type: key });
	return [
		...kind('folder').map((o) => ({
			key: o.entry.id,
			path: o.entry.id,
			type: 'folder',
			...stateField(o)
		})),
		...kind('file').map((o) => ({
			key: o.entry.id,
			path: o.entry.id,
			type: extensionOf(o.entry.name),
			...stateField(o)
		})),
		tile(HOME_TILES.examples),
		...(canOpenFolder ? [tile(HOME_TILES.openFolder)] : []),
		tile(HOME_TILES.openFiles)
	];
}

/** Lists why the page can't read an entry yet, each a badge on its tile (see homeHints). */
const TILE_STATES = ['gone', 'failed', 'reconnect'] as const;

/** Says why the page can't read an entry yet, where it can't: gone, unreadable, or waiting for a click. */
function stateOf(o: Opened): (typeof TILE_STATES)[number] | undefined {
	if (o.gone) return 'gone';
	if (o.failed) return 'failed';
	if (o.access !== 'granted') return 'reconnect';
	return undefined;
}

/** Holds a tile's badge, where the page can't read its entry yet. */
const stateField = (o: Opened) => {
	const state = stateOf(o);
	return state ? { state } : {};
};

/**
 * Builds the home page's kind: its tiles open (the examples, a picker, an opened folder, a file
 * opened by itself), and what the reader opened is forgotten, staying on disk. Always big icons.
 */
export function homeKind(h: KindHost): FolderKind {
	const rowKey = (rows: readonly FileRow[], p: Path) => rowAt(rows, p)?.key;
	/** Opens what a tile is keyed by, from the click or key itself: the pickers open only from one. */
	async function open(key: string) {
		if (key === HOME_TILES.openFiles) return h.host.pickFiles();
		if (key === HOME_TILES.openFolder) return h.pickFolder();
		if (key === HOME_TILES.examples) return h.show(EXAMPLES_FOLDER, '');
		const o = h.ws.openedOf(key);
		if (!o) return;
		const { id, kind } = o.entry;
		// Kept from a last visit: the browser asks again before the page may read it.
		if (o.access !== 'granted' || o.failed) {
			const view = await h.ws.reconnect(id);
			const why = view && whyClosed(view);
			// A note that goes by itself: the tile's mark keeps saying why.
			if (why) return toast(why, undefined, { tone: 'warn' });
		}
		if (kind === 'folder') h.show(id, '');
		else await h.host.openDoc({ id });
	}
	return {
		id: HOME_FOLDER,
		onDisk: false,
		fixedMode: 'large',
		name: () => t('app.home'),
		listed: () => ({ files: [] }),
		rows: () => homeRows(h.ws.opened, supported()),
		baseHints: () => homeHints(h.ws.opened),
		commands: (rows) => (rowPath) => {
			const key = rowKey(rows(), rowPath);
			if (key === undefined) return [];
			const opening: RowCommand = {
				label: t('folders.open'),
				icon: IconFolderOpen,
				key: 'Enter',
				run: () => inBackground(open(key))
			};
			const o = h.ws.openedOf(key);
			if (!o) return [opening];
			return [
				opening,
				{
					label: t('folders.forget', { name: o.entry.name }),
					icon: IconX,
					key: 'Delete',
					run: () => h.forget([o])
				}
			];
		},
		picked: (rows) => (paths) => {
			const opened = paths
				.map((p) => h.ws.openedOf(rowKey(rows(), p)))
				.filter((o): o is Opened => !!o);
			if (!opened.length) return [];
			return [
				{
					label: t('folders.forgetPicked'),
					key: 'Delete',
					run: () => h.forget(opened)
				}
			];
		},
		open: (key) => inBackground(open(key)),
		read: () => Promise.resolve(undefined),
		place: () => undefined
	};
}

/** Sets how the home page shows: big icons, each named as the reader knows it. */
export function homeHints(opened: readonly Opened[]): Hints {
	const hints = fileTableHints('large');
	return {
		...hints,
		// Why an entry can't be read yet marks its tile, its name left as it is.
		$: { ...hints.$, badge: 'state' },
		path: {
			...hints.path,
			values: {
				[HOME_TILES.examples]: t('folders.examples'),
				[HOME_TILES.openFolder]: t('folders.openFolder'),
				[HOME_TILES.openFiles]: t('app.openFiles'),
				...Object.fromEntries(opened.map((o) => [o.entry.id, o.entry.name]))
			}
		},
		state: {
			hidden: true,
			icons: {
				gone: 'alert',
				failed: 'alert',
				reconnect: 'lock'
			},
			values: Object.fromEntries(
				TILE_STATES.map((state) => [state, t('folders.tileState', { state })])
			)
		}
	};
}
