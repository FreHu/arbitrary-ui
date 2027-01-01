// The app's address names what shows, so it can be copied and sent: the folder in Files, the file
// open (an example, or a file in a folder the app remembers), the layout, and the value last jumped to
// (`at`, Alt+click).
// `?example=orders&layout=stacked&panes=preview,editor`, `?folder=handbook&dir=docs&layout=one&panes=files`,
// `?folder=handbook&dir=docs&file=docs/setup.md&layout=side&panes=files,preview`.
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import type { FolderMatch } from '@arbitrary-ui/core/input/folder-path';
import {
	pathPattern,
	patternPath,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import type { LinkedPlace } from '@arbitrary-ui/viewer/render/diagram/linked-files.svelte.ts';
import type { EditorPlace } from '#web/editor/codemirror.ts';
import { FOLDER_MODES } from '#web/workspace/listing.ts';
import { PANES, type LinkedLayout, type Pane } from './pane-layout.ts';

/** Names a file inside a folder the app remembers: the folder's name, and the path inside it. */
export interface FolderFile {
	folder: string;
	file: string;
}

/**
 * Names a folder shown in the preview: a remembered folder by its name, or the examples, `dir` inside
 * it ('' for itself), and how it shows (`details`, `tree`, an icon size, or what its files make
 * together: `playlist`).
 */
export interface FolderPlace {
	folder?: string;
	examples?: true;
	dir: string;
	mode?: string;
}

/** Holds what an address names, each part where it names it. */
export interface Address extends LinkedLayout {
	/** Holds an example, as core's exampleLink names it. */
	example?: string;
	/** Holds a file in a remembered folder; an example named too wins. */
	inFolder?: FolderFile;
	/** Holds a folder shown in the preview; a file named too wins. */
	place?: FolderPlace;
	/** Holds the value last jumped to (`at`), which the panes showing the document bring into view. */
	at?: Path;
	/** Marks that the settings page shows (`?settings`); anything else named loses to it. */
	settings?: true;
}

/** Lists the parameters, in the order the address writes them. */
const PARAMS = [
	'settings',
	'example',
	'examples',
	'folder',
	'dir',
	'file',
	'mode',
	'layout',
	'panes',
	'at'
] as const;
/** Lists the parameters that say where the reader is, as against how the window is laid out. */
const PLACE_PARAMS = new Set<string>([
	'settings',
	'example',
	'examples',
	'folder',
	'dir',
	'file',
	'mode'
]);

export function readAddress(search: string): Address {
	const q = new URLSearchParams(search);
	const example = q.get('example') || undefined;
	const folder = q.get('folder');
	const file = q.get('file')?.replace(/^\/+/, '');
	const layout = q.get('layout');
	const dir = q.get('dir')?.replace(/^\/+|\/+$/g, '') ?? '';
	const mode = q.get('mode') || undefined;
	// Files' place beside the open file: the same folder, `dir` written to say so (`&dir` at its top).
	let place: FolderPlace | undefined;
	if (q.has('examples') && !file)
		place = {
			examples: true,
			dir,
			mode
		};
	else if (folder && (!file || q.has('dir')))
		place = {
			folder,
			dir,
			mode
		};
	return {
		...(q.has('settings') ? { settings: true as const } : {}),
		example,
		inFolder: !example && folder && file ? { folder, file } : undefined,
		place,
		at: patternPath(q.get('at') ?? ''),
		panes: linkedPanes(q.get('panes'), layout === 'one'),
		stacked: STACKED[layout ?? '']
	};
}

/**
 * Returns where an address says the reader is, without how the window is laid out: two addresses with
 * the same are the same place, and moving between places is a step Back undoes.
 */
export function placeOf(search: string): string {
	const q = new URLSearchParams(search);
	return [...q]
		// A folder's own top is named only while Files shows: hiding Files is no step.
		.filter(([k, v]) => PLACE_PARAMS.has(k) && (k !== 'dir' || v !== ''))
		// How a folder shows (Tree, Flat, icons) is a view of the same place; a playlist isn't.
		.filter(([k, v]) => k !== 'mode' || !isOneOf(FOLDER_MODES, v))
		.map(([k, v]) => `${k}=${v}`)
		.join('&');
}

const STACKED: Record<string, boolean | undefined> = {
	stacked: true,
	side: false
};

/** Reads panes like `preview,editor`: the first pane then the second; one name, or `layout=one`, shows one pane. */
function linkedPanes(
	value: string | null,
	one: boolean
): [Pane, Pane] | undefined {
	const named = value?.split(',').filter((p) => isOneOf(PANES, p)) ?? [];
	if (named.length === 0 || named.every((p) => p === 'none')) return undefined;
	if (one || named.length === 1)
		return [named.find((p) => p !== 'none')!, 'none'];
	return [named[0], named[1]];
}

/** Holds what shows, for the address to name. */
export interface Shown {
	settings?: boolean;
	example?: string;
	inFolder?: FolderFile;
	place?: FolderPlace;
	panes: [Pane, Pane];
	stacked: boolean;
	/** Holds the value last jumped to, while the document shows. */
	at?: Path;
}

/**
 * Holds where you were in each pane when you jumped from there, kept in the history entry you jumped
 * from: Back puts the panes, the preview's scroll and the editor's selection back.
 */
export interface ViewState {
	panes: [Pane, Pane];
	preview?: number;
	editor?: EditorPlace;
	/** Holds which documents were open in the list of a markdown file's links, and where it was. */
	linked?: LinkedPlace;
	/** Names files compared that showed, kept in the page's memory: Back shows them again, unsaved view choices included. */
	comparison?: number;
}

/**
 * Builds the query naming what shows, the address's other parameters (`from`) kept as they are. Paths,
 * pane lists and the value jumped to keep their `/`, `,`, `$` and brackets as typed, which a query may
 * hold, so the address reads.
 */
export function addressQuery(search: string, shown: Shown): string {
	const rest = new URLSearchParams(search);
	for (const p of PARAMS) rest.delete(p);
	const one = shown.panes.includes('none');
	const file = shown.example ? undefined : shown.inFolder;
	// Files' place goes with the open document where one address can name both: any beside an
	// example; beside a file, its own folder (the two would share `folder` and `dir`).
	const p = shown.place;
	const place =
		p && (!file || (!p.examples && p.folder === file.folder)) ? p : undefined;
	const ours: Record<(typeof PARAMS)[number], string | undefined> = {
		settings: shown.settings ? '' : undefined,
		example: shown.example,
		examples: place?.examples ? '' : undefined,
		folder: file?.folder ?? place?.folder,
		dir: file && place ? place.dir : place?.dir || undefined,
		file: file?.file,
		mode: place?.mode,
		layout: one ? 'one' : layoutName(shown.stacked),
		panes: one ? shown.panes.find((p) => p !== 'none') : shown.panes.join(','),
		at: shown.at && pathPattern(shown.at)
	};
	const parts = [
		rest.toString(),
		...PARAMS.flatMap((p) => {
			const v = ours[p];
			if (v === undefined) return [];
			// `?examples`, a flag.
			return [v === '' ? p : `${p}=${readable(v)}`];
		})
	].filter(Boolean);
	return parts.length ? `?${parts.join('&')}` : '';
}

const layoutName = (stacked: boolean) => (stacked ? 'stacked' : 'side');

const readable = (s: string) =>
	encodeURIComponent(s).replace(/%(2F|2C|24|5B|5D)/gi, (e) =>
		decodeURIComponent(e)
	);

/** Describes a remembered file or folder, as far as finding a link's file in it goes. */
export interface FolderView {
	entry: { id: string; kind: 'file' | 'folder'; name: string };
	access: 'granted' | 'prompt' | 'denied';
	failed?: string;
}

/**
 * Finds where a link's file is among the remembered folders: open it, the folder needs reading again,
 * the folder doesn't have it, or no folder of that name is remembered. Folders sharing the name
 * are looked through in turn, a readable one holding the file first; `find` looks in one on disk,
 * its letter case aside (core's inFolder), the first of several in other cases taken.
 */
export async function findLinked(
	opened: readonly FolderView[],
	link: FolderFile,
	find: (id: string, path: string) => Promise<FolderMatch | undefined>
): Promise<
	| { open: { id: string; path: string } }
	| { reconnect: string }
	| { missing: true }
	| { unknown: true }
> {
	const named = opened.filter(
		(o) => o.entry.kind === 'folder' && o.entry.name === link.folder
	);
	if (!named.length) return { unknown: true };
	for (const o of named) {
		if (o.access !== 'granted' || o.failed) continue;
		const m = await find(o.entry.id, link.file);
		const path = m && ('path' in m ? m.path : m.several[0]);
		if (path) return { open: { id: o.entry.id, path } };
	}
	const closed = named.find((o) => o.access !== 'granted' || o.failed);
	return closed ? { reconnect: closed.entry.id } : { missing: true };
}
