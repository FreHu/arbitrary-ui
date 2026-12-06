import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { pageSizeOf, type FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { PAGE_SIZES } from './table-view';

/** Describes what a paged view hands its pages: its options, its own default size, how many items. */
export interface PagedHost {
	fieldOptions: () => FieldOptions | undefined;
	/** Returns the size a page has when the options don't say: the reader's pick, else the view's own. */
	defaultSize: () => number;
	/** Counts the items being paged. */
	count: () => number;
	/** Writes a count in the reader's language. */
	format: (n: number) => string;
	/**
	 * Keeps a size the reader picked as their choice of the `pageSize` option (see ViewChoices); `null`
	 * for the default. Unset, the view keeps the pick itself.
	 */
	choose?: (size: number | null) => void;
}

/**
 * Holds a view's pages: how many items a page holds (what the reader picked, else the `pageSize`
 * option's, else the view's default), which one shows, and the range it covers. A table and the tiles
 * page the same way, so no view draws every item of a big list at once.
 */
export class Paged {
	readonly #host: PagedHost;
	/** Holds the size picked, where the host doesn't keep it as a choice. */
	#picked = $state<number>();
	/** Holds a size for as long as something lasts (a table filling the window), over the chosen one. */
	lasting = $state<number>();
	page = $state(0);

	constructor(host: PagedHost) {
		this.#host = host;
	}

	/** Holds how many items a page holds. Picking one makes it the reader's choice. */
	get size(): number {
		return (
			this.lasting
			?? this.#picked
			?? pageSizeOf(this.#host.fieldOptions())
			?? this.#host.defaultSize()
		);
	}

	set size(size: number) {
		this.lasting = undefined;
		const { choose } = this.#host;
		if (choose) choose(size === this.#host.defaultSize() ? null : size);
		else this.#picked = size;
	}

	/** Lists the sizes the reader can pick: the usual ones, and the one the page has. */
	readonly sizes = $derived.by(() =>
		PAGE_SIZES.includes(this.size)
			? [...PAGE_SIZES]
			: [...PAGE_SIZES, this.size].sort((a, b) => a - b)
	);

	readonly count = $derived.by(() =>
		Math.max(1, Math.ceil(this.#host.count() / this.size))
	);

	readonly current = $derived(Math.min(this.page, this.count - 1));
	/** Holds where the page shown starts, as an index into every item. */
	readonly start = $derived(this.current * this.size);

	/** Returns the items of the page shown. */
	slice<T>(items: readonly T[]): T[] {
		return items.slice(this.start, this.start + this.size);
	}

	/** Says which items the page shows, of how many: "1–25 of 1,200". */
	readonly rangeText = $derived.by(() => {
		const fmt = this.#host.format;
		const n = this.#host.count();
		return t('table.range', {
			first: fmt(Math.min(n, this.start + 1)),
			last: fmt(Math.min(n, this.start + this.size)),
			total: fmt(n)
		});
	});
}
