// Opens the files an exported page carries in the document's place, as a click on a link to one asks, and follows
// the browser's Back and Forward and the address between them.
import { companionName, isBinaryFile } from '@arbitrary-ui/core/input/sidecar';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { followLink } from '@arbitrary-ui/core/input/follow-link';
import {
	folderOf,
	amongFiles,
	folderPath,
	inFolder,
	linkTarget,
	namesAmong,
	readInFolder
} from '@arbitrary-ui/core/input/folder-path';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import {
	readBeside,
	readFolderAui,
	readText
} from '@arbitrary-ui/core/input/read-beside';
import { bytesOf, textIn } from '@arbitrary-ui/core/input/text-in';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LocalFile } from '@arbitrary-ui/viewer/render/context';
import { hrefOf, type OpenLink } from '@arbitrary-ui/viewer/render/links';
import { activeElement } from '@arbitrary-ui/viewer/render/active-element';
import {
	docShown,
	type DocShown
} from '@arbitrary-ui/viewer/preview-page/doc-shown';

/** Names what shows: a carried file by its path, or the document the page was made of where there is none. */
export interface Place {
	path?: string;
	/** Names the heading the link led to. */
	heading?: string;
}

/** Names a link of a text: its address as written, and which of those with it. */
interface Clicked {
	href: string;
	nth: number;
}

/** Lists the links with the address `href`, in their order. */
const linksTo = (href: string) =>
	[...document.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(
		(a) => hrefOf(a) === href
	);

/** Names the link that has the keyboard, as one does that is clicked. */
function clickedLink(): Clicked | undefined {
	const a = activeElement();
	if (!(a instanceof HTMLAnchorElement)) return undefined;
	const href = hrefOf(a);
	return { href, nth: linksTo(href).indexOf(a) };
}

/** Holds what an entry of the browser's history keeps, to come back to it. */
interface Entry extends Place {
	/** Counts the entries of this page up to it. */
	n: number;
	/** Names the document it was opened from; unset for one opened by its address. */
	from?: string;
	/** Holds how far down it was as the reader left it. */
	top?: number;
	/** Holds the link they left it by. */
	clicked?: Clicked;
}

/** Holds the carried file shown. */
export interface Carried {
	path: string;
	shown: DocShown;
	/** Names the document it was opened from. */
	from?: string;
	heading?: { fragment: string };
}

/** Writes `place` as the address ends in it: `#file=docs/orders.csv`, and `&at=prices` for a heading. */
export function hashOf({ path, heading }: Place): string {
	if (path === undefined) return '';
	const at = heading ? `&at=${encodeURIComponent(heading)}` : '';
	return `#file=${encodeURIComponent(path).replaceAll('%2F', '/')}${at}`;
}

/** Reads the place an address names (hashOf); any other names the document the page was made of. */
export function placeOf(hash: string): Place {
	// Read in one call: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const named = new URLSearchParams(hash.replace(/^#/, ''));
	const path = named.get('file');
	if (!path) return {};
	const heading = named.get('at');
	return { path, ...(heading && { heading }) };
}

/** Matches a web page: one beside this page on a server opens there, as links between exported pages do. */
const WEB_PAGE = /\.html?$/i;

/** Waits this many frames for the page to be as long as it was, as its tables and pictures draw. */
const FRAMES = 90;

/** Scrolls to where the reader was, as soon as the page is long enough, unless they scroll first, and gives the link they left by the keyboard. */
function scrollBack(top: number, clicked?: Clicked) {
	let left = FRAMES;
	const stop = () => (left = 0);
	const own = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
	for (const e of own) addEventListener(e, stop, { once: true, passive: true });
	let link = clicked;
	requestAnimationFrame(function step() {
		const a = link && linksTo(link.href)[link.nth];
		if (a) {
			a.focus({ preventScroll: true });
			link = undefined;
		}
		if (left-- > 0) {
			scrollTo({ top, behavior: 'instant' });
			if (Math.abs(scrollY - top) > 1 || link) {
				requestAnimationFrame(step);
				return;
			}
		}
		for (const e of own) removeEventListener(e, stop);
	});
}

export class CarriedPages {
	/** Holds the carried file shown; unset, the document the page was made of shows. */
	current = $state.raw<Carried>();
	/** Says a file the address names is being read, so the document doesn't show before it. */
	starting = $state((entryKept() ?? placeOf(location.hash)).path !== undefined);
	/** Names the heading a link back to the document led to. */
	heading = $state.raw<{ fragment: string }>();

	readonly #read: LocalFile;
	readonly #paths: () => string[];
	readonly #name: string;
	readonly #language: string;
	readonly #unlinked: Readonly<Record<string, readonly string[]>>;
	/** Holds how far down each entry was as Back or Forward left it: an entry left can't be written. */
	// Read as an entry shows again, never drawn from: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #tops = new Map<number, number>();
	#entry: Entry = { n: 0 };
	/** Counts what was asked to show: a slower one before it is dropped. */
	#asked = 0;

	/**
	 * Takes what reads a carried file by its path, what lists them, the name of the document the page was made of, and
	 * the page's language. `unlinked` lists the links that show as words (ExportedDoc.unlinked).
	 */
	constructor(o: {
		read: LocalFile;
		paths: () => string[];
		name: string;
		language: string;
		unlinked?: Readonly<Record<string, readonly string[]>>;
	}) {
		this.#read = o.read;
		this.#paths = o.paths;
		this.#name = o.name;
		this.#language = o.language;
		this.#unlinked = o.unlinked ?? {};
	}

	/** Shows what the address names and follows Back and Forward from then on; gives what stops that. */
	start(): () => void {
		const kept = entryKept();
		const entry = kept ?? { n: 0, ...placeOf(location.hash) };
		this.#entry = entry;
		if (kept) history.scrollRestoration = 'manual';
		if (entry.path !== undefined || kept)
			inBackground(this.#return(entry, entry.top ?? 0));
		const went = () => {
			this.#tops.set(this.#entry.n, scrollY);
			// An address typed by hand has nothing kept with it.
			const to = entryKept() ?? {
				n: this.#entry.n + 1,
				...placeOf(location.hash)
			};
			const { path: was } = this.#entry;
			this.#entry = to;
			if (!entryKept() && to.path === was) return;
			inBackground(this.#return(to, this.#tops.get(to.n) ?? to.top ?? 0));
		};
		// A refresh starts where the reader was, which the browser no longer sees to.
		const going = () => {
			if (entryKept()) keep({ ...this.#entry, top: scrollY }, location.hash);
		};
		addEventListener('popstate', went);
		addEventListener('pagehide', going);
		return () => {
			removeEventListener('popstate', went);
			removeEventListener('pagehide', going);
		};
	}

	/** Opens the file a link in the document shown leads to, where the page carries it; any other is the browser's. */
	readonly openLink: OpenLink = Object.assign(
		(href: string) =>
			followLink(this.#dir, href, this.#disk, {
				open: (path, heading) =>
					this.#open({
						path: path === this.#name ? undefined : path,
						heading
					}),
				openOther: 'never',
				showFolder: 'never',
				makeMissing: 'never'
			}),
		{
			words: (href: string) => {
				const at = this.#entry.path ?? '';
				if (!Object.hasOwn(this.#unlinked, at)) return false;
				const to = this.#pathOf(href);
				return (
					to !== undefined
					&& this.#unlinked[at].some((written) => this.#pathOf(written) === to)
				);
			},
			takes: (href: string) => {
				const target = linkTarget(this.#dir, href);
				if (!target || 'outside' in target || !target.path) return false;
				const name = baseName(target.path);
				if (WEB_PAGE.test(name) || isBinaryFile(name)) return false;
				const found = amongFiles(target.path, this.#listed());
				return (
					!!found && ('several' in found || this.#listed().includes(found.path))
				);
			},
			address: (href: string) => {
				const target = linkTarget(this.#dir, href);
				if (!target || !('path' in target) || !this.openLink.takes?.(href))
					return undefined;
				const found = amongFiles(target.path, this.#listed());
				if (!found || 'several' in found) return undefined;
				const path = found.path === this.#name ? undefined : found.path;
				return here(hashOf({ path, heading: target.fragment }) || '#');
			}
		}
	);

	/** Reads a file the document shown names, from its own folder. */
	readonly localFile: LocalFile = (path) =>
		readInFolder(this.#dir, path, this.#read, this.#namesIn);

	/** Goes back to the document this file was opened from: a step back, or the page's own where its address opened it. */
	back() {
		if (this.#entry.from !== undefined) history.back();
		else inBackground(this.#open({}));
	}

	/** Reads every item of the file shown, where only its first were read. */
	async readWhole() {
		const at = this.current;
		if (!at) return;
		const shown = await this.#load(at.path, true);
		if (this.current === at) this.current = { ...at, shown };
	}

	/** Gives the path a link in the document shown leads to; undefined for none. */
	#pathOf(href: string): string | undefined {
		const target = linkTarget(this.#dir, href);
		return target && 'path' in target ? target.path : undefined;
	}

	/** Gives the folder of the document shown. */
	get #dir() {
		return folderOf(this.#entry.path ?? '');
	}

	/** Lists what a link may lead to: the files carried, and the document the page was made of. */
	#listed = () => [...this.#paths(), this.#name];

	#namesIn = (dir: string) => Promise.resolve(namesAmong(this.#listed(), dir));

	readonly #disk = {
		find: (path: string) => inFolder(path, this.#namesIn),
		kindAt: async (path: string) => {
			if (this.#listed().includes(path)) return 'file' as const;
			return (await this.#namesIn(path)) ? ('folder' as const) : undefined;
		}
	};

	/** Shows `place` as a step of its own, which Back takes back. */
	async #open(place: Place) {
		const asked = ++this.#asked;
		// A link to the text it is in moves in it, and is no step.
		if (place.path === this.#entry.path) {
			if (place.heading) this.#goTo({ fragment: place.heading });
			else scrollTo({ top: 0, behavior: 'instant' });
			return { opened: true as const };
		}
		let shown: DocShown | undefined;
		try {
			shown =
				place.path === undefined ? undefined : await this.#load(place.path);
		} catch (e) {
			return { failed: true as const, reason: messageOf(e) };
		}
		if (asked !== this.#asked) return { opened: true as const };
		const left = this.#entry;
		const from = left.path ?? this.#name;
		history.scrollRestoration = 'manual';
		this.#tops.delete(left.n);
		keep({ ...left, top: scrollY, clicked: clickedLink() }, location.hash);
		this.#entry = { n: left.n + 1, from, ...place };
		keep(this.#entry, hashOf(place), true);
		this.#show(shown);
		if (!place.heading) scrollTo({ top: 0, behavior: 'instant' });
		return { opened: true as const };
	}

	/** Shows an entry again, as far down as it was. */
	async #return(entry: Entry, top: number) {
		const asked = ++this.#asked;
		let shown: DocShown | undefined;
		try {
			if (entry.path !== undefined) shown = await this.#load(entry.path);
		} catch (e) {
			// A page cut short, or an address that names a file it doesn't carry: the document shows.
			console.error(e);
			this.#entry = { n: entry.n };
			keep(this.#entry, '');
		}
		if (asked !== this.#asked) return;
		// Where it was wins over the heading it was first opened at.
		this.#show(shown, top > 0);
		scrollBack(top, entry.clicked);
	}

	/** Goes to a heading of the text shown. */
	#goTo(heading: { fragment: string }) {
		if (this.current) this.current = { ...this.current, heading };
		else this.heading = heading;
	}

	#show(shown: DocShown | undefined, there = false) {
		this.starting = false;
		const { path, heading, from } = this.#entry;
		const at = heading && !there ? { fragment: heading } : undefined;
		this.heading = path === undefined ? at : undefined;
		this.current =
			path === undefined || !shown
				? undefined
				: { path, shown, from, heading: at };
	}

	/** Reads a carried file and what lies beside it, as opening it in its folder would. */
	async #load(path: string, whole = false): Promise<DocShown> {
		const blob = await this.#read(path);
		if (!blob) throw new Error(path);
		const name = baseName(path);
		const bytes = await bytesOf(blob);
		const root = {
			read: async (p: string) => {
				const found = await this.#read(p);
				return found && bytesOf(found);
			}
		};
		const folder = {
			read: async (p: string) => {
				const at = folderPath(folderOf(path), p);
				return at === undefined ? undefined : root.read(at);
			}
		};
		const companion = companionName(name);
		const [beside, folderAui, joined] = await Promise.all([
			readBeside(folder, name, textIn(bytes)),
			readFolderAui(root, path),
			companion === undefined ? undefined : readText(folder, companion)
		]);
		return docShown(
			{ name, text: bytes },
			{ ...beside, folderAui, companion: joined },
			this.#language,
			whole
		);
	}
}

const KEY = 'carried';

/** Gives what the history entry shown keeps of this page. */
const entryKept = () => (history.state as { [KEY]?: Entry } | null)?.[KEY];

/** Gives the page's own address, ending in `hash`. */
const here = (hash: string) => location.href.replace(/#.*$/s, '') + hash;

/** Keeps `entry` in the history entry shown, or in a new one, under the address that ends in `hash`. */
function keep(entry: Entry, hash: string, anew = false) {
	const state = { [KEY]: entry };
	const write = (...url: [string?]) =>
		anew
			? history.pushState(state, '', ...url)
			: history.replaceState(state, '', ...url);
	try {
		write(here(hash));
	} catch {
		// A frame that may not change its address still has a history.
		write();
	}
}
