// The app's address names what shows, so it can be copied and sent: the file (an example, or a
// file in a folder the app remembers) and the layout. `?example=orders&layout=stacked&panes=preview,editor`,
// `?folder=handbook&file=docs/setup.md&layout=one&panes=preview`.
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { PANES, type LinkedLayout, type Pane } from './pane-layout.ts';

/** A file inside a folder the app remembers: the folder's name, and the path inside it. */
export interface FolderFile {
	folder: string;
	file: string;
}

/** What an address names, each part where it names it. */
export interface Address extends LinkedLayout {
	/** An example, as core's exampleLink names it. */
	example?: string;
	/** A file in a remembered folder; an example named too wins. */
	inFolder?: FolderFile;
}

/** The parameters, in the order the address writes them. */
const PARAMS = ['example', 'folder', 'file', 'layout', 'panes'] as const;

export function readAddress(search: string): Address {
	const q = new URLSearchParams(search);
	const example = q.get('example') || undefined;
	const folder = q.get('folder');
	const file = q.get('file')?.replace(/^\/+/, '');
	const layout = q.get('layout');
	return {
		example,
		inFolder: !example && folder && file ? { folder, file } : undefined,
		panes: linkedPanes(q.get('panes'), layout === 'one'),
		stacked: STACKED[layout ?? '']
	};
}

const STACKED: Record<string, boolean | undefined> = {
	stacked: true,
	side: false
};

/** `preview,editor`: the first pane then the second; one name, or `layout=one`, shows one pane. */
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

/** What shows, for the address to name. */
export interface Shown {
	example?: string;
	inFolder?: FolderFile;
	panes: [Pane, Pane];
	stacked: boolean;
}

/**
 * The query naming what shows, the address's other parameters (`from`) kept as they are. Paths
 * and pane lists keep their `/` and `,` as typed, which a query may hold, so the address reads.
 */
export function addressQuery(search: string, shown: Shown): string {
	const rest = new URLSearchParams(search);
	for (const p of PARAMS) rest.delete(p);
	const one = shown.panes.includes('none');
	const ours: Record<(typeof PARAMS)[number], string | undefined> = {
		example: shown.example,
		folder: shown.example ? undefined : shown.inFolder?.folder,
		file: shown.example ? undefined : shown.inFolder?.file,
		layout: one ? 'one' : layoutName(shown.stacked),
		panes: one ? shown.panes.find((p) => p !== 'none') : shown.panes.join(',')
	};
	const parts = [
		rest.toString(),
		...PARAMS.flatMap((p) =>
			ours[p] === undefined ? [] : [`${p}=${readable(ours[p])}`]
		)
	].filter(Boolean);
	return parts.length ? `?${parts.join('&')}` : '';
}

const layoutName = (stacked: boolean) => (stacked ? 'stacked' : 'side');

const readable = (s: string) =>
	encodeURIComponent(s).replace(/%2F/gi, '/').replace(/%2C/gi, ',');

/** What a remembered folder holds, as far as finding a link's file in it goes. */
export interface FolderView {
	entry: { id: string; kind: 'file' | 'folder'; name: string };
	access: 'granted' | 'prompt' | 'denied';
	failed?: string;
	files?: { path: string }[];
}

/**
 * Where a link's file is among the remembered folders: open it, the folder needs reading again,
 * the folder doesn't have it, or no folder of that name is remembered. Folders sharing the name
 * are looked through in turn, a readable one holding the file first; its letter case aside, as a
 * disk that doesn't tell case apart would find it.
 */
export function findLinked(
	opened: readonly FolderView[],
	link: FolderFile
):
	| { open: { id: string; path: string } }
	| { reconnect: string }
	| { missing: true }
	| { unknown: true } {
	const named = opened.filter(
		(o) => o.entry.kind === 'folder' && o.entry.name === link.folder
	);
	if (!named.length) return { unknown: true };
	const lower = link.file.toLowerCase();
	for (const o of named) {
		if (o.access !== 'granted' || o.failed || !o.files) continue;
		const f =
			o.files.find((x) => x.path === link.file)
			?? o.files.find((x) => x.path.toLowerCase() === lower);
		if (f) return { open: { id: o.entry.id, path: f.path } };
	}
	const closed = named.find((o) => o.access !== 'granted' || o.failed);
	return closed ? { reconnect: closed.entry.id } : { missing: true };
}
