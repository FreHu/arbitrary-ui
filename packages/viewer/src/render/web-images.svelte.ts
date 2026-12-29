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
	/** The reader let what has a built address load (built-address.ts), images and sounds, in this document. */
	built = $state(false);
	/** The reader let the CSS that comes with this document load from the web. */
	styles = $state(false);
}

/**
 * Describes an image that waits: its address, whether a formula built it (built-address.ts), and whether
 * the document's own CSS names it.
 */
export interface WaitingImage {
	url: string;
	built?: boolean;
	styles?: boolean;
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

	/** Tells whether the reader let what has a built address load in this document. */
	get builtAllowed() {
		return this.#answers().built;
	}

	/** Lets everything with a built address load in this document. */
	allowBuilt() {
		this.#answers().built = true;
	}

	/**
	 * Lists the sites the document's own CSS loads from: every one after the reader's answer, none before,
	 * whatever they allowed. Its selectors see the data, so which of its images load tells what is in it.
	 */
	get stylesFrom(): WebSites {
		return this.#answers().styles ? [EVERY_SITE] : [];
	}

	/** Lets the document's own CSS load from the web in this document. */
	allowStyles() {
		this.#answers().styles = true;
	}

	/** Shows all of the document's images, but those that need allowBuilt or allowStyles. */
	showAll() {
		this.#answers().shown = true;
	}

	/** Shows the images from `site` in this document. */
	showSite(site: string) {
		this.#answers().sites.add(site);
	}

	#waiting = new SvelteMap<object, WaitingImage[]>();

	/** Lists the addresses waiting that stand in the data, one per image. */
	get written() {
		return this.#urls((w) => !w.built && !w.styles);
	}

	/** Lists the addresses waiting that a formula built, one per image. */
	get built() {
		return this.#urls((w) => !!w.built);
	}

	/** Lists the addresses waiting that the document's own CSS names. */
	get styles() {
		return this.#urls((w) => !!w.styles);
	}

	#urls(which: (w: WaitingImage) => boolean) {
		return [...this.#waiting.values()]
			.flat()
			.filter(which)
			.map((w) => w.url);
	}

	/** Lists the sites the waiting images with a written address come from, each with its first image's address and how many wait. */
	get sites() {
		const out: { site: string; url: string; count: number }[] = [];
		for (const url of this.written) {
			const site = siteOf(url);
			if (!site) continue;
			const seen = out.find((o) => o.site === site);
			if (seen) seen.count++;
			else out.push({ site, url, count: 1 });
		}
		return out;
	}

	/** Tells whether the reader let the image at `url` load on this page. */
	shows({ url, built }: WaitingImage) {
		if (built) return this.builtAllowed;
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

	/** Adds `images()` to the page's while the calling component lives. */
	hold(images: () => WaitingImage[]) {
		const key = {};
		$effect(() => {
			this.#waiting.set(key, images());
			return () => {
				this.#waiting.delete(key);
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
