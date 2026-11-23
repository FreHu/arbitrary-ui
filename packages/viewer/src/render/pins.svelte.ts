import { untrack } from 'svelte';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/*
 * Pinned columns stick at their edge; the select and index columns stick before those pinned
 * left. Each sticky cell's `left` (or `right`) is the width of the sticky cells between it and
 * its edge, measured in the header: the header cells marked `data-pin` (or `data-pin-right`)
 * with the key they stand for.
 */
export class PinOffsets {
	#edges: () => PinEdges;
	/** Holds the header row; bind it with `bind:this`. */
	headRow = $state<HTMLTableRowElement>();
	#left = $state<Record<string, number>>({});
	#right = $state<Record<string, number>>({});

	/**
	 * Call during component setup. `pinned` says whether anything is pinned; whatever it reads
	 * (columns, a checkbox column coming and going) measures again when it changes. `edges`
	 * names the last column pinned left and the first pinned right, which get an edge line.
	 */
	constructor(pinned: () => boolean, edges: () => PinEdges) {
		this.#edges = edges;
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

	/**
	 * Returns what a cell of column `key` (or of the select or index column) carries to stick: its
	 * classes and its inline `left` and `right`. A cell that sticks nowhere gets empty ones.
	 */
	attrs(key: string): PinAttrs {
		const left = this.left(key);
		const right = this.right(key);
		if (!left && !right) return NOT_PINNED;
		const { last, firstRight } = this.#edges();
		return {
			class: `pinned${key === last ? ' pin-edge' : ''}${key === firstRight ? ' pin-edge-right' : ''}`,
			style: `${left ? `left:${left};` : ''}${right ? `right:${right};` : ''}`
		};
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
		setOwn(out, k, x);
		x += th.getBoundingClientRect().width;
	}
	return out;
}

/** Names the columns that end a run of pinned ones, where the edge line is drawn. */
export type PinEdges = {
	last: string | undefined;
	firstRight: string | undefined;
};

/** Holds a sticky cell's classes and inline style, to put on the cell. */
export type PinAttrs = { class: string; style: string | undefined };

/** Shares one object among every cell that sticks nowhere, so a table without pins allocates nothing per cell. */
const NOT_PINNED: PinAttrs = { class: '', style: undefined };
