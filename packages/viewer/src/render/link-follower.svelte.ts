// Has the host open a link to a path, and keeps what to say under it where it stayed shut: for the links in a document,
// and for the list of the files it links to. LinkNote.svelte shows the note.
import type { Created } from '@arbitrary-ui/core/input/follow-link';
import { urlPath } from '@arbitrary-ui/core/input/folder-path';
import { inBackground } from './in-background';
import {
	hrefOf,
	linkFromRoot,
	shutBecause,
	type LinkHow,
	type OpenLink
} from './links';

/** Gives a link's own address, when it is a path in the document's folder: not `#…`, `https:`, `//host`. */
function pathLink(a: HTMLAnchorElement) {
	const href = hrefOf(a);
	return href.startsWith('#') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)
		? undefined
		: href;
}

export class LinkFollower {
	/** Holds what became of the last link the host couldn't open, said under it. */
	note = $state.raw<{
		anchor: HTMLElement;
		message: string;
		create?: () => Promise<Created>;
		pick?: { path: string; open: () => void }[];
	}>();
	readonly #open: () => OpenLink | undefined;

	/** Takes the host's `openLink`; where it has none, every link is the browser's. */
	constructor(open: () => OpenLink | undefined) {
		this.#open = open;
	}

	/**
	 * Takes a click or a middle click on a link to a path, whatever the keys held: the browser would ask the page's own
	 * server for it. Any other link, or click, stays the browser's.
	 */
	click(e: MouseEvent, a: HTMLAnchorElement) {
		const href = pathLink(a);
		const open = this.#open();
		if (!open || href === undefined || e.button > 1) return;
		if (open.takes?.(href) === false) return;
		// The link's own address opens it in a tab or a window.
		if (
			open.address
			&& (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
		)
			return;
		e.preventDefault();
		inBackground(
			this.follow(a, href, e.button ? undefined : { beside: e.shiftKey })
		);
	}

	/** Asks the host to open a link, and says under `a` what kept it shut. */
	async follow(a: HTMLElement, href: string, how?: LinkHow): Promise<void> {
		const open = this.#open();
		if (!open) return;
		this.note = undefined;
		const r = await open(href, how);
		const message = shutBecause(r, urlPath(href) ?? href);
		if (!message || !a.isConnected) return;
		this.note = {
			anchor: a,
			message,
			create: 'missing' in r ? r.create : undefined,
			pick:
				'several' in r
					? r.several.map((path) => ({
							path,
							open: () => inBackground(this.follow(a, linkFromRoot(path, href)))
						}))
					: undefined
		};
	}
}
