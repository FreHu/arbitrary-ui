import { untrack } from 'svelte';

/*
 * Pinned columns stick at their edge; the select and index columns stick before those pinned
 * left. Each sticky cell's `left` (or `right`) is the width of the sticky cells between it and
 * its edge, measured in the header: the header cells marked `data-pin` (or `data-pin-right`)
 * with the key they stand for.
 */
export class PinOffsets {
	/** Holds the header row; bind it with `bind:this`. */
	headRow = $state<HTMLTableRowElement>();
	#left = $state<Record<string, number>>({});
	#right = $state<Record<string, number>>({});

	/**
	 * Call during component setup. `pinned` says whether anything is pinned; whatever it reads
	 * (columns, a checkbox column coming and going) measures again when it changes.
	 */
	constructor(pinned: () => boolean) {
		$effect(() => {
			const row = this.headRow;
			if (!row || !pinned()) {
				// Written only when it changes: every write from an effect makes Svelte walk all that
				// depends on it, and with tables nested in tables that walk froze the page for minutes.
				if (Object.keys(untrack(() => this.#left)).length) this.#left = {};
				if (Object.keys(untrack(() => this.#right)).length) this.#right = {};
				return;
			}
			const measure = () => {
				const cells = [...row.children] as HTMLElement[];
				const left = offsets(cells, (th) => th.dataset.pin);
				const right = offsets(cells.reverse(), (th) => th.dataset.pinRight);
				if (JSON.stringify(left) !== JSON.stringify(untrack(() => this.#left)))
					this.#left = left;
				if (
					JSON.stringify(right) !== JSON.stringify(untrack(() => this.#right))
				)
					this.#right = right;
			};
			measure();
			const ro = new ResizeObserver(measure);
			for (const th of row.children) ro.observe(th);
			return () => ro.disconnect();
		});
	}

	/** Returns sticky placement for a leading cell, keyed like the header's `data-pin`. */
	left(key: string): string | undefined {
		const x = this.#left[key];
		return x === undefined ? undefined : `${x}px`;
	}

	/** Returns sticky placement for a trailing cell, keyed like the header's `data-pin-right`. */
	right(key: string): string | undefined {
		const x = this.#right[key];
		return x === undefined ? undefined : `${x}px`;
	}
}

/** Measures each marked cell's distance from the edge `cells` start at, up to the first unmarked one. */
function offsets(
	cells: HTMLElement[],
	keyOf: (th: HTMLElement) => string | undefined
): Record<string, number> {
	const out: Record<string, number> = {};
	let x = 0;
	for (const th of cells) {
		const k = keyOf(th);
		if (!k) break;
		out[k] = x;
		x += th.getBoundingClientRect().width;
	}
	return out;
}
