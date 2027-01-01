// Works out the files a markdown document shows and links to, and those each linked document does in turn, for the
// structure view's list and its diagram: what is listed, what is missing, and which documents are open. A linked
// document is read only once it is opened.
import {
	documentLinks,
	encodedPath,
	type DocumentLink
} from '@arbitrary-ui/core/input/document-files';
import {
	parseMarkdown,
	isMarkdownName
} from '@arbitrary-ui/core/infer/markdown';
import { embedMaxBytes } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf, joinPath } from '@arbitrary-ui/core/input/folder-path';
import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { LocalFile } from '../context';

/** Says what is at each of `hrefs`, links as the document writes them, in their order; undefined where the host can't tell. */
export type LinkPlaces = (
	hrefs: readonly string[]
) => Promise<readonly LinkPlace[] | undefined>;

/** Says what a link leads to: `unknown` where the host can't tell, so nothing is called missing. */
export type Found = 'unknown' | LinkPlace['kind'];

/** Holds a file, folder or page a document shows or links to. */
export interface LinkedFile {
	/** Names it among the document's others: its path from the opened folder where that is known, else as written. */
	key: string;
	/** Holds the address that leads there from the document shown. */
	href: string;
	name: string;
	/** Holds its folder, with the slash at its end; '' for none. */
	folder: string;
	found: Found;
	shown: boolean;
	times: number;
}

/** Holds what one document shows and links to. */
export interface LinkedFiles {
	/** Lists its files and folders, in its order. */
	files: readonly LinkedFile[];
	/** Lists the addresses of the web pages it links to. */
	web: readonly string[];
}

/** Writes the address of a link in the document at `path` (from the opened folder) as one from the folder's root. */
export const fromRoot = (path: string, href: string) =>
	href.startsWith('/')
		? href
		: `/${joinPath(encodedPath(folderOf(path)), href)}`;

/** Lists what `links` lead to, given what the host found at each: several that lead to one file are one. */
export function linkedFiles(
	links: readonly DocumentLink[],
	places: readonly LinkPlace[] | undefined,
	hrefs: readonly string[]
): LinkedFiles {
	// Made and read in one call: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const files = new Map<string, LinkedFile>();
	const web: string[] = [];
	for (const [i, link] of links.entries()) {
		if (link.web) {
			web.push(link.path);
			continue;
		}
		const place = places?.[i];
		// A word that looks like a path is one only where there is such a file.
		if (link.unsure && place?.kind !== 'file') continue;
		const path =
			place && 'path' in place && place.path ? place.path : link.path;
		const known = files.get(path);
		if (known) {
			known.times += link.times;
			known.shown ||= link.shown;
			continue;
		}
		const name = baseName(path) || path;
		files.set(path, {
			key: path,
			href: hrefs[i],
			name,
			folder: path.slice(0, path.length - name.length),
			found: place?.kind ?? 'unknown',
			shown: link.shown,
			times: link.times
		});
	}
	return { files: [...files.values()], web };
}

/** Says what became of reading a linked document. */
export type Read =
	| { kind: 'reading' }
	| { kind: 'failed'; reason?: string }
	| ({ kind: 'read' } & LinkedFiles);

/** Holds a file where it is listed: one named by two documents is listed under each. */
export interface FileNode {
	/** Names the place: the keys from the document shown down to it. */
	id: string;
	file: LinkedFile;
	depth: number;
	/** Says it is the document shown, or one it is listed under: it can't be opened again inside itself. */
	inside?: 'top' | 'above';
	/** Says it may be opened, to list what it shows and links to. */
	opens: boolean;
	/** Holds what it shows and links to, while it is open. */
	read?: Read;
}

/** Separates the keys in a node's id: no path holds it. */
const UNDER = '\n';

export class LinkedFilesModel {
	/** Holds the documents open, by their node's id; the list and the diagram share it. */
	readonly open = new SvelteSet<string>();
	readonly #read = new SvelteMap<string, Read>();
	readonly #top: () => LinkedFiles;
	readonly #own: () => string | undefined;
	readonly #host: () => { linkPlaces?: LinkPlaces; localFile?: LocalFile };

	/** Takes what the document shown shows and links to, its path from the opened folder where that is known, and the host's readers. */
	constructor(
		top: () => LinkedFiles,
		own: () => string | undefined,
		host: () => { linkPlaces?: LinkPlaces; localFile?: LocalFile }
	) {
		this.#top = top;
		this.#own = own;
		this.#host = host;
	}

	/** Closes every document: another is shown. */
	reset() {
		this.open.clear();
		this.#read.clear();
	}

	/** Lists the files of the document shown, or those under `of`, in their document's order. */
	under(of?: FileNode): FileNode[] {
		const from = of ? of.read : this.#top();
		if (!from || !('files' in from)) return [];
		const above = of?.id.split(UNDER) ?? [];
		const own = this.#own();
		const reads = !!this.#host().localFile;
		return from.files.map((file) => {
			const { key, found } = file;
			const id = of ? of.id + UNDER + key : key;
			let inside: FileNode['inside'];
			if (key === own) inside = 'top';
			else if (above.includes(key)) inside = 'above';
			const opens =
				reads && !inside && found === 'file' && isMarkdownName(file.name);
			return {
				id,
				file,
				depth: above.length,
				inside,
				opens,
				...(opens
					&& this.open.has(id) && {
						read: this.#read.get(key) ?? { kind: 'reading' }
					})
			};
		});
	}

	/** Opens a document, or closes it. Its file is read each time it opens, as it may have changed since. */
	async toggle(node: FileNode): Promise<void> {
		if (!node.opens) return;
		if (this.open.delete(node.id)) return;
		this.open.add(node.id);
		const { key } = node.file;
		const read = await this.#readFile(key).catch((e: unknown): Read => ({
			kind: 'failed',
			reason: reasonOf(e)
		}));
		this.#read.set(key, read);
	}

	async #readFile(path: string): Promise<Read> {
		const { localFile, linkPlaces } = this.#host();
		const file = await localFile?.(`/${path}`);
		if (!file || file.size > embedMaxBytes(path)) return { kind: 'failed' };
		const links = documentLinks(parseMarkdown(await textOfBlob(file)));
		const hrefs = links.map((l) => (l.web ? l.href : fromRoot(path, l.href)));
		return {
			kind: 'read',
			...linkedFiles(links, await linkPlaces?.(hrefs), hrefs)
		};
	}
}

/** Lists the groups of the document's own files, in the order they show. */
export const GROUPS = ['missing', 'shown', 'linked'] as const;
export type Group = (typeof GROUPS)[number];

const groupOf = ({ found, shown }: LinkedFile): Group => {
	if (found === 'missing') return 'missing';
	return shown ? 'shown' : 'linked';
};

/** Counts the files a document lists before "Show more", and how many each click adds. */
export const STEP = 200;

/** Describes a line of the list. */
export type Line =
	| { kind: 'heading'; id: string; group: Group; count: number }
	| { kind: 'file'; id: string; depth: number; node: FileNode }
	/** Says under an open document why it lists nothing. */
	| {
			kind: 'note';
			id: string;
			depth: number;
			says: 'reading' | 'failed' | 'none';
			reason?: string;
	  }
	| { kind: 'more'; id: string; depth: number; of: string; left: number }
	/** Stands for every page on the web; its pages follow while it is open. */
	| { kind: 'web'; id: string; depth: 0; count: number; opened: boolean }
	| { kind: 'page'; id: string; depth: 1; href: string };

/** Names the line that stands for the pages on the web. */
export const WEB = '\n web';

/** Lists the lines the list draws: the document's own files in groups, those of each open document under it, the web's last. */
export function linesOf(
	model: LinkedFilesModel,
	web: readonly string[],
	/** Counts the files shown of a group or a document, past STEP, by its id. */
	shown: ReadonlyMap<string, number>,
	webOpen: boolean
): Line[] {
	const out: Line[] = [];
	const add = (nodes: readonly FileNode[], of: string, depth: number) => {
		const limit = shown.get(of) ?? STEP;
		for (const node of nodes.slice(0, limit)) {
			out.push({ kind: 'file', id: node.id, depth, node });
			const { read } = node;
			if (!read) continue;
			const note = (says: 'reading' | 'failed' | 'none', reason?: string) =>
				out.push({
					kind: 'note',
					id: `${node.id}\n note`,
					depth: depth + 1,
					says,
					reason
				});
			if (read.kind === 'failed') note('failed', read.reason);
			else if (read.kind === 'reading') note('reading');
			else if (!read.files.length) note('none');
			else add(model.under(node), node.id, depth + 1);
		}
		if (nodes.length > limit)
			out.push({
				kind: 'more',
				id: `${of}\n more`,
				depth,
				of,
				left: nodes.length - limit
			});
	};
	const own = Map.groupBy(model.under(), (n) => groupOf(n.file));
	for (const group of GROUPS) {
		const nodes = own.get(group);
		if (!nodes) continue;
		const id = `\n ${group}`;
		out.push({ kind: 'heading', id, group, count: nodes.length });
		add(nodes, id, 0);
	}
	if (web.length) {
		out.push({
			kind: 'web',
			id: WEB,
			depth: 0,
			count: web.length,
			opened: webOpen
		});
		if (webOpen)
			for (const href of web)
				out.push({ kind: 'page', id: `${WEB}\n${href}`, depth: 1, href });
	}
	return out;
}
