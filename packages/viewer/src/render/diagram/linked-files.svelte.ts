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
	isMarkdownName,
	type MarkdownDoc,
	type NamedFence
} from '@arbitrary-ui/core/infer/markdown';
import { embedMaxBytes } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { folderOf, joinPath } from '@arbitrary-ui/core/input/folder-path';
import { optionsBeside } from '@arbitrary-ui/core/input/masked-file';
import { bytesOf, textOfBlob } from '@arbitrary-ui/core/input/text-in';
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { LocalFile } from '../context';
import { markdownCheck } from '../markdown/markdown-check.svelte';
import type { LinkPlaces } from '../links';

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
	/** Says a mask covers its name everywhere the document has it: it shows, as the structure shows the file itself, but no search may find it. */
	masked: boolean;
}

/** Holds a page on the web a document links to; `masked` as a file's. */
export interface LinkedPage {
	href: string;
	masked: boolean;
}

/** Holds what one document shows and links to. */
export interface LinkedFiles {
	/** Lists its files and folders, in its order. */
	files: readonly LinkedFile[];
	/** Lists the addresses of the web pages it links to. */
	web: readonly LinkedPage[];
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
	hrefs: readonly string[],
	/** Holds the paths of those the document names where no mask covers them; unset, all of them. */
	unmasked?: ReadonlySet<string>
): LinkedFiles {
	// Made and read in one call: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const files = new Map<string, LinkedFile>();
	const web: LinkedPage[] = [];
	for (const [i, link] of links.entries()) {
		const masked = !!unmasked && !unmasked.has(link.path);
		if (link.web) {
			web.push({ href: link.path, masked });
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
			known.masked &&= masked;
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
			times: link.times,
			masked
		});
	}
	return { files: [...files.values()], web };
}

/**
 * Lists the paths a document names where none of `masks` covers them (linkedFiles); undefined where they cover nothing of
 * it. A document they hide whole names none.
 */
export function unmaskedPaths(
	doc: MarkdownDoc,
	masks: readonly (AuiOptions | undefined)[]
): ReadonlySet<string> | undefined {
	const shown = masks.reduce<unknown>((v, m) => masked(v, m), doc);
	if (shown === doc) return undefined;
	// Made here and only read: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	return new Set(documentLinks(shown).map((l) => l.path));
}

/** Holds how the list was when a file opened from it, for Back: what a history entry can keep. */
export interface LinkedPlace {
	open: string[];
	more: [of: string, count: number][];
	web: boolean;
	/** Holds how far down the list was. */
	top?: number;
	/** Holds where the diagram was moved to. */
	drawing?: { scale: number; dx: number; dy: number };
}

/** Says what became of reading a linked document. */
export type Read =
	| { kind: 'reading' }
	/** Holds what the host threw, where it did. */
	| { kind: 'failed'; error?: unknown }
	/** Left unread: reading it would freeze the page (markdownCheck). */
	| { kind: 'slow'; from: Source }
	| ({ kind: 'read'; from: Source } & LinkedFiles);

/** Holds the text a linked document was read from, so the same text isn't read again. */
interface Source {
	text: string;
	/** Is unset where the text was left unread. */
	doc?: MarkdownDoc;
}

/** Holds a file where it is listed: one named by two documents is listed under each. */
export interface FileNode {
	/** Names the place: the keys from the document shown down to it. */
	id: string;
	file: LinkedFile;
	depth: number;
	/** Says it is the document shown, or one it is listed under: only the reader's click on its arrow opens it, or they would open without end. */
	inside?: boolean;
	/** Says it may be opened, to list what it shows and links to. */
	opens: boolean;
	/** Holds what it shows and links to, while it is open. */
	read?: Read;
}

/** Tells whether expanding or collapsing what is under a document would do anything. */
export const expands = ({ opens, inside, read }: FileNode) =>
	opens && (!inside || !!read);

/** Says a mask may cover any name of a document. Never added to: not state. */
const NONE: ReadonlySet<string> = new Set();

/** Separates the keys in a node's id: no path holds it. */
const UNDER = '\n';
/** Gives the key of the file at a node's id. */
const keyOf = (id: string) => id.split(UNDER).at(-1)!;

/** Limits the documents one Expand all opens: each is read, and drawn as a box. */
export const EXPANDED = 300;
/** Limits the documents it reads at a time. */
const READ_AT_ONCE = 8;

/** Holds what reading a linked document takes. */
export interface LinkedHost {
	linkPlaces?: LinkPlaces;
	localFile?: LocalFile;
	/** Gives the masks the document shown sets on the file at a path, beside that one's own. */
	masksOn?: (path: string) => AuiOptions | undefined;
	/** Tells whether a linked document may be opened in the list; unset, each there is. */
	mayOpen?: (path: string) => boolean;
}

export class LinkedFilesModel {
	/** Holds the documents open, by their node's id; the list and the diagram share it. */
	readonly open = new SvelteSet<string>();
	/** Counts the files shown past the first ones, by what lists them. */
	readonly more = new SvelteMap<string, number>();
	/** Says the pages on the web are listed. */
	webOpen = $state(false);
	readonly #read = new SvelteMap<string, Read>();
	readonly #top: () => LinkedFiles;
	readonly #own: () => string | undefined;
	readonly #host: () => LinkedHost;

	/** Takes what the document shown shows and links to, its path from the opened folder where that is known, and the host's readers. */
	constructor(
		top: () => LinkedFiles,
		own: () => string | undefined,
		host: () => LinkedHost
	) {
		this.#top = top;
		this.#own = own;
		this.#host = host;
	}

	/** Closes every document: another is shown. */
	reset() {
		this.#closed++;
		this.open.clear();
		this.#read.clear();
		this.more.clear();
		this.webOpen = false;
	}

	/** Tells what is open and listed now (restore). */
	place(): LinkedPlace {
		return { open: [...this.open], more: [...this.more], web: this.webOpen };
	}

	/** Gives the documents read, for a view of the same document made anew (restore). */
	get reads(): ReadonlyMap<string, Read> {
		// Handed over as it is, never drawn from.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		return new Map(this.#read);
	}

	/** Opens what `place` found open, each document as `reads` has it (readAgain), or else read anew. */
	async restore(
		{ open, more, web }: LinkedPlace,
		reads?: ReadonlyMap<string, Read>
	): Promise<void> {
		this.reset();
		for (const [key, read] of reads ?? [])
			if (read.kind === 'read' || read.kind === 'slow')
				this.#read.set(key, read);
		this.webOpen = web;
		for (const [of, count] of more) this.more.set(of, count);
		for (const id of open) this.open.add(id);
		await this.#readAll(open.map(keyOf).filter((k) => !this.#read.has(k)));
	}

	/** Reads the open documents again, as their files and what they link to may have changed: what was read shows until then. */
	readAgain(): Promise<void> {
		return this.#readAll([...this.open].map(keyOf));
	}

	/** Reads the documents at `paths`, each once, a few at a time; stops where everything was closed. */
	async #readAll(paths: readonly string[]): Promise<void> {
		const closed = this.#closed;
		const once = paths.filter((p, i) => paths.indexOf(p) === i);
		for (
			let i = 0;
			i < once.length && closed === this.#closed;
			i += READ_AT_ONCE
		)
			await Promise.all(
				once.slice(i, i + READ_AT_ONCE).map((path) => this.#readInto(path))
			);
	}

	/** Lists the files of the document shown, or those under `of`, in their document's order. */
	under(of?: FileNode): FileNode[] {
		const from = of ? of.read : this.#top();
		if (!from || !('files' in from)) return [];
		const above = of?.id.split(UNDER) ?? [];
		const own = this.#own();
		const { localFile, mayOpen } = this.#host();
		return from.files.map((file) => {
			const { key, found } = file;
			const id = of ? of.id + UNDER + key : key;
			const opens =
				!!localFile
				&& found === 'file'
				&& isMarkdownName(file.name)
				&& (mayOpen?.(key) ?? true);
			return {
				id,
				file,
				depth: above.length,
				inside: key === own || above.includes(key),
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
		await this.#readInto(node.file.key);
	}

	/** Counts the times everything was closed: an expandAll still reading then ends. */
	#closed = 0;

	/**
	 * Opens the documents under `from`, or all from the document shown, level by level. Each opens once, at the first
	 * place it is met, and none inside itself: documents that link to each other would be listed without end. Resolves
	 * to false where it stopped at EXPANDED documents.
	 *
	 * `oneLevel` opens the nearest level that has one closed, and no more: every one in it, open elsewhere or not.
	 */
	async expandAll(from?: FileNode, oneLevel = false): Promise<boolean> {
		const closed = this.#closed;
		// Worked with here alone: not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const met = new Set([...this.open].map(keyOf));
		let left = EXPANDED;
		let level = from ? [from] : this.under();
		while (level.length) {
			const fresh: FileNode[] = [];
			for (const node of level) {
				const { key } = node.file;
				if (!node.opens || node.inside || node.read) continue;
				if (!oneLevel && met.has(key)) continue;
				if (fresh.length === left) break;
				met.add(key);
				fresh.push(node);
			}
			left -= fresh.length;
			await this.#readAll(fresh.map(({ file }) => file.key));
			if (closed !== this.#closed) return true;
			// Opened together once read: the list and the drawing move once a level.
			for (const { id } of fresh) this.open.add(id);
			if (!left) return false;
			if (oneLevel && fresh.length) return true;
			level = level.flatMap((node) =>
				this.open.has(node.id)
					? this.under({ ...node, read: this.#read.get(node.file.key) })
					: []
			);
		}
		return true;
	}

	/** Closes `from` and the documents open under it, or all. */
	collapseAll(from?: FileNode) {
		this.#closed++;
		for (const id of [...this.open])
			if (!from || id === from.id || id.startsWith(from.id + UNDER))
				this.open.delete(id);
	}

	/** Counts the readings begun of each document: one that ends after a later one is dropped. */
	// Never drawn from: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #begun = new Map<string, number>();

	async #readInto(path: string) {
		const begun = (this.#begun.get(path) ?? 0) + 1;
		this.#begun.set(path, begun);
		const read = await this.#readFile(path).catch((e: unknown): Read => ({
			kind: 'failed',
			error: e
		}));
		if (begun === this.#begun.get(path) || !this.#read.has(path))
			this.#read.set(path, read);
	}

	async #readFile(path: string): Promise<Read> {
		const { localFile, linkPlaces, masksOn } = this.#host();
		const file = await localFile?.(`/${path}`);
		if (!file || file.size > embedMaxBytes(path)) return { kind: 'failed' };
		const text = await textOfBlob(file);
		const last = this.#read.get(path);
		let from = last && 'from' in last ? last.from : undefined;
		if (from?.text !== text)
			from = (await markdownCheck.readable(text, path))
				? { text, doc: parseMarkdown(text) }
				: { text };
		const { doc } = from;
		if (!doc) return { kind: 'slow', from };
		const beside = await optionsBeside(path, async (p) => {
			const found = await localFile?.(`/${p}`);
			return found && bytesOf(found);
		});
		// Where its aui file doesn't read, what it masks isn't known: nothing of it may be found.
		const unmasked = beside.unknown
			? NONE
			: unmaskedPaths(doc, [beside.auiOptions, masksOn?.(path)]);
		const links = documentLinks(doc);
		const hrefs = links.map((l) => (l.web ? l.href : fromRoot(path, l.href)));
		return {
			kind: 'read',
			from,
			...linkedFiles(links, await linkPlaces?.(hrefs), hrefs, unmasked)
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

/** Sorts the document's own files into their groups, in the order those show; a group with none is left out. */
export function inGroups(nodes: readonly FileNode[]): [Group, FileNode[]][] {
	const by = Map.groupBy(nodes, (n) => groupOf(n.file));
	return GROUPS.flatMap((g): [Group, FileNode[]][] => {
		const own = by.get(g);
		return own ? [[g, own]] : [];
	});
}

/** Describes a line of the list. */
export type Line =
	| { kind: 'heading'; id: string; group: Group; count: number }
	| { kind: 'file'; id: string; depth: number; node: FileNode }
	/** Says under an open document why it lists nothing. */
	| {
			kind: 'note';
			id: string;
			depth: number;
			read: Read;
	  }
	/** Stands for a fenced block of the document that has a name. */
	| { kind: 'fence'; id: string; depth: 0; fence: NamedFence }
	| { kind: 'more'; id: string; depth: number; of: string; left: number }
	/** Stands for every page on the web; its pages follow while it is open. */
	| { kind: 'web'; id: string; depth: 0; count: number; opened: boolean }
	| { kind: 'page'; id: string; depth: 1; href: string };

/** Names the line that stands for the pages on the web. */
export const WEB = '\n web';

/** Names the line of a page on the web. */
export const pageId = (href: string) => `${WEB}\n${href}`;

/** Names the line of a fenced block. */
export const fenceId = ({ path }: NamedFence) => `\n fence ${path.join(' ')}`;

/** Lists the lines the list draws: the document's own files in groups, those of each open document under it, the web's last. */
export function linesOf(
	model: LinkedFilesModel,
	web: readonly LinkedPage[],
	fences: readonly NamedFence[] = [],
	/** Limits what a group lists before "Show more"; unset, STEP. */
	first: Partial<Record<Group, number>> = {}
): Line[] {
	const out: Line[] = [];
	const add = (
		nodes: readonly FileNode[],
		of: string,
		depth: number,
		start = STEP
	) => {
		const limit = start + (model.more.get(of) ?? 0);
		for (const node of nodes.slice(0, limit)) {
			out.push({ kind: 'file', id: node.id, depth, node });
			const { read } = node;
			if (!read) continue;
			if (read.kind === 'read' && read.files.length)
				add(model.under(node), node.id, depth + 1);
			else
				out.push({
					kind: 'note',
					id: `${node.id}\n note`,
					depth: depth + 1,
					read
				});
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
	const own = inGroups(model.under());
	for (const group of GROUPS) {
		const nodes = own.find(([g]) => g === group)?.[1] ?? [];
		// What a fence holds shows in the document, as an embedded file does.
		const named = group === 'shown' ? fences : [];
		const count = nodes.length + named.length;
		if (!count) continue;
		const id = `\n ${group}`;
		out.push({ kind: 'heading', id, group, count });
		add(nodes, id, 0, first[group]);
		for (const fence of named)
			out.push({ kind: 'fence', id: fenceId(fence), depth: 0, fence });
	}
	if (web.length) {
		out.push({
			kind: 'web',
			id: WEB,
			depth: 0,
			count: web.length,
			opened: model.webOpen
		});
		if (model.webOpen)
			for (const { href } of web)
				out.push({ kind: 'page', id: pageId(href), depth: 1, href });
	}
	return out;
}
