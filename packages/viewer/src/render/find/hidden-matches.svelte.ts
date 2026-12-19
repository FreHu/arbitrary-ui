// Tells a find which of its matches the reader's own choices hide: a table's filter or its search box
// leaves out the row a match is in. Each table that hides rows adds itself while it does; a find asks
// all of them, marks those matches hidden, steps past them, and offers to clear what hides one.
import type { Path } from '@arbitrary-ui/core/infer/aui';

/** Names what hides a match: a column filter, or the table's search box. */
export type HiddenBy = 'filter' | 'search';

/** Says what one view hides, and clears it on the reader's word. */
export interface Hider {
	/** Says what hides the value at `at`, where this view hides it. */
	hiddenBy(at: Path): HiddenBy | undefined;
	/** Clears what hides the value at `at`: only `by`, the one the reader was offered. */
	show(at: Path, by: HiddenBy): void;
}

/** Holds the views that hide rows at the moment, for a find to ask. */
export class HiddenMatches implements Hider {
	#hiders = $state.raw<Hider[]>([]);

	/** Adds a view that hides rows; returns what takes it out again. */
	add(h: Hider): () => void {
		this.#hiders = [...this.#hiders, h];
		return () => (this.#hiders = this.#hiders.filter((x) => x !== h));
	}

	hiddenBy(at: Path): HiddenBy | undefined {
		for (const h of this.#hiders) {
			const by = h.hiddenBy(at);
			if (by) return by;
		}
		return undefined;
	}

	show(at: Path, by: HiddenBy) {
		for (const h of this.#hiders)
			if (h.hiddenBy(at) === by) {
				h.show(at, by);
				return;
			}
	}
}
