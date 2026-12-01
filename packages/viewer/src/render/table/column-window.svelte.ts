import { SvelteMap } from 'svelte/reactivity';

/**
 * Tracks, for a windowed table (see column-window.ts), where its scroll box is scrolled to sideways, and
 * how wide each column was when it rendered. Widths only grow, so a column scrolled back into
 * view is as wide as before and nothing jumps; and measuring settles instead of going round.
 */
export class WindowedColumns {
	scrollLeft = $state(0);
	readonly widths = new SvelteMap<string, number>();
	#frame = 0;

	/** Reads the position once a frame; attach it as the scroll box's scroll handler. */
	onscroll = (e: Event) => {
		const box = e.currentTarget as HTMLElement;
		if (this.#frame) return;
		this.#frame = requestAnimationFrame(() => {
			this.#frame = 0;
			this.scrollLeft = box.scrollLeft;
		});
	};

	/** Measures the rendered headings' widths, from the header row. */
	measure(headRow: HTMLTableRowElement | undefined) {
		if (!headRow) return;
		for (const th of headRow.querySelectorAll<HTMLElement>('th[data-key]')) {
			const key = th.dataset.key!;
			const w = Math.ceil(th.getBoundingClientRect().width);
			if (w > (this.widths.get(key) ?? 0)) this.widths.set(key, w);
		}
	}
}
