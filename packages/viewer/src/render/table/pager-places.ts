// Where a table's page controls sit, for TableView: above in its toolbar, below its rows, or both.
import type { Pager } from '@arbitrary-ui/core/infer/aui';

/** Describes what decides where the page controls go. */
export interface PagerContext {
	/** Holds the table's `pager` option. */
	option: Pager | undefined;
	/** Holds where the reader wants the controls, from the display settings. */
	pick: Pager | undefined;
	/** Tells whether the table has no pages: every row in one long scroll. */
	unpaged: boolean;
	/** Tells whether the table has a toolbar to hold the controls above: a small table has none. */
	toolbar: boolean;
	/** Tells whether the search covers the toolbar. */
	searchOpen: boolean;
	pageCount: number;
}

/** Gives the place a pick names; `none`, in a view that pages anyway (cards), names none. */
const placeOf = (pick: Pager | undefined) =>
	pick === 'none' ? undefined : pick;

/**
 * Places the page controls: where the table's `pager` option says, else where the reader wants them
 * (below by default). Without a toolbar, or with the search covering it, they sit below whatever the
 * pick, so no table is left unpageable. Below, they show only past one page, unless they are below
 * alone: then a one-page table shows its rows and page size there too. An unpaged table has none.
 */
export function pagerPlaces(o: PagerContext): {
	above: boolean;
	below: boolean;
} {
	if (o.unpaged) return { above: false, below: false };
	const at = placeOf(o.option) ?? placeOf(o.pick) ?? 'bottom';
	const below = at !== 'top' || !o.toolbar || o.searchOpen;
	const always = at === 'bottom' && o.toolbar;
	return {
		above: at !== 'bottom' && !o.searchOpen,
		below: below && (o.pageCount > 1 || always)
	};
}
