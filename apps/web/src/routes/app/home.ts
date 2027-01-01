// Lists the home page as a folder table's rows: each folder and file the reader opened, then the
// app's own tiles (the examples, Open folder, Open files…, Paste). A tile is keyed by what it opens, an
// opened entry by its id, so two folders of the same name are two tiles; the names it shows come
// from the path column's `values` option. Its kind (homeKind) is what its tiles do.
import IconFolderOpen from '~icons/lucide/folder-open';
import IconX from '~icons/lucide/x';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import type { RowCommand } from '@arbitrary-ui/viewer/render/table/row-commands';
import { fileTableOptions, type FileRow } from '#web/workspace/listing.ts';
import { supported } from '#web/workspace/handover.ts';
import type { Opened } from '#web/workspace/workspace.svelte.ts';
import { whyClosed, type FolderKind, type KindHost } from './folder-kinds';
import { EXAMPLES_FOLDER, HOME_FOLDER, rowAt } from './folder-view';

/** Keys the home page's own tiles. An opened entry's id is a UUID, never one of these. */
export const HOME_TILES = {
	examples: 'examples',
	openFiles: 'open-files',
	openFolder: 'open-folder',
	paste: 'paste',
	settings: 'settings',
	whatsNew: 'whats-new'
} as const;

/** Tells whether a home page row is one of the app's own tiles, not something the reader opened. */
export const isHomeTile = (row: { path?: unknown }) =>
	(Object.values(HOME_TILES) as unknown[]).includes(row.path);

/**
 * Lists the home page's tiles: what the reader opened, folders first, then the app's own (Open
 * folder only where the browser can keep a folder, Open files…, Paste, the examples, the settings, What's
 * new, marked while it holds changes the reader hasn't seen), which the viewer shows on a line of
 * their own (isHomeTile).
 */
export function homeRows(
	opened: readonly Opened[],
	canOpenFolder: boolean,
	changesUnseen = false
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
		...(canOpenFolder ? [tile(HOME_TILES.openFolder)] : []),
		tile(HOME_TILES.openFiles),
		tile(HOME_TILES.paste),
		tile(HOME_TILES.examples),
		tile(HOME_TILES.settings),
		{
			...tile(HOME_TILES.whatsNew),
			...(changesUnseen && { state: 'new' as const })
		}
	];
}

/** Lists why the page can't read an entry yet, each a badge on its tile (see homeOptions). */
const TILE_STATES = ['gone', 'failed', 'silent', 'reconnect', 'new'] as const;

/** Says why the page can't read an entry yet, where it can't: gone, unreadable, unanswered, or waiting for a click. */
function stateOf(o: Opened): (typeof TILE_STATES)[number] | undefined {
	if (o.gone) return 'gone';
	if (o.failed) return 'failed';
	if (o.silent) return 'silent';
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
	/** Opens what a tile is keyed by, from the click or key itself: the pickers and the clipboard open only from one. */
	async function open(key: string) {
		if (key === HOME_TILES.openFiles) return h.host.pickFiles();
		if (key === HOME_TILES.paste) return h.host.paste();
		if (key === HOME_TILES.openFolder) return h.pickFolder();
		if (key === HOME_TILES.examples) return h.show(EXAMPLES_FOLDER, '');
		if (key === HOME_TILES.settings) return h.showSettings();
		if (key === HOME_TILES.whatsNew) return h.host.showChangelog();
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
		rows: () => homeRows(h.ws.opened, supported(), h.host.changelogUnseen()),
		baseOptions: () => homeOptions(h.ws.opened),
		commands: (rows) => (rowPath) => {
			const key = rowKey(rows(), rowPath);
			if (key === undefined) return [];
			const opening: RowCommand = {
				label: t('common.open'),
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
		open: (key) => inBackground(open(key)),
		place: () => undefined
	};
}

/** Sets how the home page shows: big icons, each by the name the reader knows. */
export function homeOptions(opened: readonly Opened[]): AuiOptions {
	const auiOptions = fileTableOptions('large');
	return {
		...auiOptions,
		// Why an entry can't be read yet marks its tile, its name left as it is.
		$: { ...auiOptions.$, badge: 'state' },
		path: {
			...auiOptions.path,
			values: {
				[HOME_TILES.examples]: t('folders.examples'),
				[HOME_TILES.openFolder]: t('folders.openFolder'),
				[HOME_TILES.openFiles]: t('app.openFiles'),
				[HOME_TILES.paste]: t('app.paste'),
				[HOME_TILES.settings]: t('common.settings'),
				[HOME_TILES.whatsNew]: t('changelog.title'),
				...Object.fromEntries(opened.map((o) => [o.entry.id, o.entry.name]))
			}
		},
		state: {
			hidden: true,
			icons: {
				gone: 'alert',
				failed: 'alert',
				silent: 'alert',
				reconnect: 'lock',
				new: 'sparkles'
			},
			values: Object.fromEntries(
				TILE_STATES.map((state) => [state, t('folders.tileState', { state })])
			)
		}
	};
}
