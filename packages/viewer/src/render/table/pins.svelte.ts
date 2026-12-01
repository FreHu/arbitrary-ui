import { stringify } from '@arbitrary-ui/core/infer/json';
import { untrack } from 'svelte';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/*
 * Pinned columns stick at their edge; the select and index columns stick before those pinned at
 * the start. Each sticky cell's offset is the width of the sticky cells between it and its edge,
 * measured in the header: the header cells marked `data-pin-start` (or `data-pin-end`) with the
 * key they stand for. A table runs left to right, so the start is the left: offsets are `left`
 * and `right`, not `inset-inline-*`, which a cell running right to left (an Arabic one, `dir`
 * auto) would read from its own right.
 */
export class PinOffsets {
	#edges: () => PinEdges;
	/** Holds the header row; bind it with `bind:this`. */
	headRow = $state<HTMLTableRowElement>();
	#start = $state<Record<string, number>>({});
	#end = $state<Record<string, number>>({});

	/**
	 * Call during component setup. `pinned` says whether anything is pinned; whatever it reads
	 * (columns, a checkbox column coming and going) measures again when it changes. `edges`
	 * names the last column pinned at the start and the first pinned at the end, which get an edge line.
	 */
	constructor(pinned: () => boolean, edges: () => PinEdges) {
		this.#edges = edges;
		$effect(() => {
			const row = this.headRow;
			if (!row || !pinned()) {
				// Written only when it changes: every write from an effect makes Svelte walk all that
				// depends on it, and with tables nested in tables that walk froze the page for minutes.
				if (Object.keys(untrack(() => this.#start)).length) this.#start = {};
				if (Object.keys(untrack(() => this.#end)).length) this.#end = {};
				return;
			}
			const measure = () => {
				const cells = [...row.children] as HTMLElement[];
				const start = offsets(cells, (th) => th.dataset.pinStart);
				const end = offsets(cells.reverse(), (th) => th.dataset.pinEnd);
				if (stringify(start) !== stringify(untrack(() => this.#start)))
					this.#start = start;
				if (stringify(end) !== stringify(untrack(() => this.#end)))
					this.#end = end;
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
		const start = this.start(key);
		const end = this.end(key);
		if (!start && !end) return NOT_PINNED;
		const { last, firstEnd } = this.#edges();
		return {
			class: `pinned${key === last ? ' pin-edge-start' : ''}${key === firstEnd ? ' pin-edge-end' : ''}`,
			style: `${start ? `left:${start};` : ''}${end ? `right:${end};` : ''}`
		};
	}

	/** Returns a cell's offset from the start edge (its `left`), keyed like the header's `data-pin-start`. */
	start(key: string): string | undefined {
		const x = this.#start[key];
		return x === undefined ? undefined : `${x}px`;
	}

	/** Returns a cell's offset from the end edge (its `right`), keyed like the header's `data-pin-end`. */
	end(key: string): string | undefined {
		const x = this.#end[key];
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
	firstEnd: string | undefined;
};

/** Holds a sticky cell's classes and inline style, to put on the cell. */
export type PinAttrs = { class: string; style: string | undefined };

/** Shares one object among every cell that sticks nowhere, so a table without pins allocates nothing per cell. */
const NOT_PINNED: PinAttrs = { class: '', style: undefined };
