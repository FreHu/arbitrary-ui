import { getContext, setContext } from 'svelte';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import { EVERY_SITE, type WebSites } from '@arbitrary-ui/core/infer/web-sites';

const KEY = Symbol('web images');

/**
 * Holds the reader's answers to the offer to show one document's images from the web. A host that shows
 * several documents in one preview gives each its own, so an answer never reaches the next document.
 */
export class WebImageAnswers {
	/** The reader asked to show all of the document's images now. */
	shown = $state(false);
	/** Holds the sites whose images the reader let load in this document only. */
	readonly sites = new SvelteSet<string>();
}

/**
 * Collects the images from the web a page holds and doesn't show (in markdown, table cells, its CSS), and
 * follows the reader's answers to the offer to show them: one count and one offer for the page, however
 * many pieces it renders in.
 */
export class WebImages {
	readonly #answers: () => WebImageAnswers;

	/** Follows `answers`, those of the document shown; without it, answers of its own. */
	constructor(answers?: () => WebImageAnswers) {
		const own = new WebImageAnswers();
		this.#answers = answers ?? (() => own);
	}

	/** Tells whether the reader asked to show all of the document's images. */
	get shown() {
		return this.#answers().shown;
	}

	/** Shows all of the document's images. */
	showAll() {
		this.#answers().shown = true;
	}

	/** Shows the images from `site` in this document. */
	showSite(site: string) {
		this.#answers().sites.add(site);
	}

	#addresses = new SvelteMap<object, string[]>();

	/** Lists the addresses of the images waiting, one per image. */
	get addresses() {
		return [...this.#addresses.values()].flat();
	}

	get count() {
		return this.addresses.length;
	}

	/** Lists the sites the waiting images come from, each with its first image's address and how many wait. */
	get sites() {
		const out: { site: string; url: string; count: number }[] = [];
		for (const url of this.addresses) {
			const site = siteOf(url);
			if (!site) continue;
			const seen = out.find((o) => o.site === site);
			if (seen) seen.count++;
			else out.push({ site, url, count: 1 });
		}
		return out;
	}

	/** Tells whether the reader let the image at `url` load on this page. */
	shows(url: string) {
		if (this.shown) return true;
		const site = siteOf(url);
		return !!site && this.#answers().sites.has(site);
	}

	/** Returns the reader's `sites` with what they let load on this page: every site, or those answered once. */
	sitesWith(sites: WebSites): WebSites {
		if (this.shown) return [EVERY_SITE];
		const here = this.#answers().sites;
		return here.size ? [...sites, ...here] : sites;
	}

	/** Adds `addresses()` to the page's while the calling component lives. */
	hold(addresses: () => string[]) {
		const key = {};
		$effect(() => {
			this.#addresses.set(key, addresses());
			return () => {
				this.#addresses.delete(key);
			};
		});
	}
}

/** Creates a page's WebImages, for what the page shows to count in and follow (`answers`: see WebImages). */
export function pageWebImages(answers?: () => WebImageAnswers): WebImages {
	const images = new WebImages(answers);
	setContext(KEY, images);
	return images;
}

/** Returns the page's WebImages, or undefined outside a page (markdown shown on its own makes its own). */
export const enclosingWebImages = () => getContext<WebImages | undefined>(KEY);
