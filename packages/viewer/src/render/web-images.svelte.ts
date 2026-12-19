import { getContext, setContext } from 'svelte';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import { EVERY_SITE, type WebSites } from '@arbitrary-ui/core/infer/web-sites';

const KEY = Symbol('web images');

/**
 * Collects the images from the web a page holds and doesn't show (in markdown, table cells, its CSS), and
 * keeps the reader's answers to the offer to show them: one count and one offer for the page, however
 * many pieces it renders in.
 */
export class WebImages {
	/** The reader asked to show all of this page's images now. */
	shown = $state(false);
	/** Holds the sites whose images the reader let load on this page only. */
	shownSites = new SvelteSet<string>();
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
		return !!site && this.shownSites.has(site);
	}

	/** Returns the reader's `sites` with what they let load on this page: every site, or those answered once. */
	sitesWith(sites: WebSites): WebSites {
		if (this.shown) return [EVERY_SITE];
		return this.shownSites.size ? [...sites, ...this.shownSites] : sites;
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

/** Creates a page's WebImages, for what the page shows to count in and follow. */
export function pageWebImages(): WebImages {
	const images = new WebImages();
	setContext(KEY, images);
	return images;
}

/** Returns the page's WebImages, or undefined outside a page (markdown shown on its own makes its own). */
export const enclosingWebImages = () => getContext<WebImages | undefined>(KEY);
