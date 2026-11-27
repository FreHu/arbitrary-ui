import { untrack } from 'svelte';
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
	/** Writes a count as the reader's language writes it. */
	format: (n: number) => string;
}

/**
 * Holds a view's pages: how many items a page holds (the `pageSize` option's, else the reader's or the
 * view's default, else what the reader picked), which one shows, and the range it covers. A table
 * and the tiles page the same way, so no view draws every item of a big list at once.
 */
export class Paged {
	readonly #host: PagedHost;
	size = $state(25);
	page = $state(0);

	constructor(host: PagedHost) {
		this.#host = host;
		let fromOptions = untrack(() => pageSizeOf(host.fieldOptions()));
		this.size = untrack(() => fromOptions ?? host.defaultSize());
		// An option that changes its size, or drops it, wins over the reader's pick; other option edits
		// leave the pick alone.
		$effect(() => {
			const size = pageSizeOf(host.fieldOptions());
			if (size === fromOptions) return;
			fromOptions = size;
			this.size = size ?? untrack(() => host.defaultSize());
		});
		// The reader's default changing moves the views that still have the default, not the ones
		// where they picked a size.
		let defaulted = untrack(() => host.defaultSize());
		$effect(() => {
			const next = host.defaultSize();
			untrack(() => {
				if (fromOptions === undefined && this.size === defaulted)
					this.size = next;
				defaulted = next;
			});
		});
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
