import { getContext, setContext } from 'svelte';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { siteOf } from '@arbitrary-ui/core/infer/values/links';

const KEY = Symbol('web images');

/**
 * Collects the images from the web a markdown page holds and doesn't show, and keeps the reader's
 * answers to the offer to show them: for the page, however many pieces of markdown (text blocks, table
 * cells) it renders in.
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

	/** Lists the sites the waiting images come from, each with its first image's address. */
	get sites() {
		const out: { site: string; url: string }[] = [];
		for (const url of this.addresses) {
			const site = siteOf(url);
			if (site && !out.some((o) => o.site === site)) out.push({ site, url });
		}
		return out;
	}

	/** Tells whether the reader let the image at `url` load on this page. */
	shows(url: string) {
		if (this.shown) return true;
		const site = siteOf(url);
		return !!site && this.shownSites.has(site);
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

/** Creates a page's WebImages, for the markdown inside it to count in and follow. */
export function pageWebImages(): WebImages {
	const images = new WebImages();
	setContext(KEY, images);
	return images;
}

/** Returns the page's WebImages, or undefined when the markdown is a page of its own (a value in data). */
export const enclosingWebImages = () => getContext<WebImages | undefined>(KEY);
