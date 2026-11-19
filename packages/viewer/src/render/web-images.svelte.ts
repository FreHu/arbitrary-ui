import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

const KEY = Symbol('web images');

/**
 * Counts the images from the web a markdown page holds and doesn't show (WebMedia off), and keeps the reader's
 * answer to the offer to show them: one count and one answer for the page, however many pieces
 * of markdown (text blocks, table cells) it renders in.
 */
export class WebImages {
	/** The reader asked to show this page's images now. */
	shown = $state(false);
	#counts = new SvelteMap<object, number>();

	get count() {
		let n = 0;
		for (const c of this.#counts.values()) n += c;
		return n;
	}

	/** Adds `count()` to the page's while the calling component lives. */
	hold(count: () => number) {
		const key = {};
		$effect(() => {
			this.#counts.set(key, count());
			return () => {
				this.#counts.delete(key);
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
