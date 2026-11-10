import { SvelteMap } from 'svelte/reactivity';
import { bucketKey, bucketLabel } from '@arbitrary-ui/core/infer/buckets';
import {
	applyFilters,
	columnValueKeys,
	describeFilter,
	filtersNothing,
	isMostlyUnique,
	valueCounts,
	valueKey,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import type { Extent } from '@arbitrary-ui/core/infer/guards';
import {
	isPrimitive,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { numericRange, type ColumnKind } from '@arbitrary-ui/core/infer/table';
import { toDate, type FormatOptions } from '@arbitrary-ui/core/infer/values';

/** What a table hands its column filters: its columns and rows, and how it shows a value. */
export interface FiltersHost {
	/** Columns the data has: a filter naming another (left from other data) is ignored. */
	available: () => ColumnKey[];
	/** The rows before any filter. */
	rows: () => Row[];
	kindOf: (c: ColumnKey) => ColumnKind;
	format: () => FormatOptions;
	/** A value as its column shows it: `true` as "Yes", a status as its chip's text. */
	shown: (c: ColumnKey, value: unknown, cells: Row['cells']) => string;
	/** The filters the hints open the table with, which the reader's own replace. */
	hinted: () => ReadonlyMap<ColumnKey, ColumnFilter>;
}

/** The filters `keep` accepts, as a new map: derived each time, never changed in place. */
function only(
	filters: Iterable<readonly [ColumnKey, ColumnFilter]>,
	keep: (c: ColumnKey, f: ColumnFilter) => boolean
): ReadonlyMap<ColumnKey, ColumnFilter> {
	return new Map([...filters].filter(([c, f]) => keep(c, f)));
}

/*
 * The header funnels' filters, one per column, and the popup that edits one. The popup offers
 * the values the other filters leave, like a spreadsheet's.
 */
export class ColumnFilters {
	/**
	 * The reader's filters, by column, also ones this data's columns lack; `null` where they
	 * cleared a hinted one.
	 */
	readonly all = new SvelteMap<ColumnKey, ColumnFilter | null>();
	/** The popup, at the button or chip that opened it. */
	popup = $state<{ column: ColumnKey; x: number; y: number }>();
	#host: FiltersHost;

	/** The filters on columns this data has: the hinted ones, with the reader's over them. */
	readonly active = $derived.by(() => {
		const hinted = [...this.#host.hinted()].filter(([c]) => !this.all.has(c));
		const own = [...this.all].filter(
			(e): e is [ColumnKey, ColumnFilter] => e[1] !== null
		);
		return only([...hinted, ...own], (c) => this.#host.available().includes(c));
	});
	/** Filters that actually narrow the rows: chips and blue funnels. */
	readonly shown = $derived(only(this.active, (_, f) => !filtersNothing(f)));
	/** What the popup offers for its column. */
	readonly choices = $derived.by(() => {
		if (!this.popup) return undefined;
		const c = this.popup.column;
		const { timeZone } = this.#host.format();
		const others = only(this.active, (k) => k !== c);
		const pool = applyFilters(this.#host.rows(), others, timeZone);
		const kind = this.#host.kindOf(c);
		const values = kind === 'other' ? valueCounts(pool, c) : [];
		let range: Extent | undefined;
		let days: { min: string; max: string } | undefined;
		if (kind === 'measure') range = numericRange(pool, c);
		if (kind === 'date') {
			const keys = pool.flatMap((r) => {
				const d = toDate(r.cells[c]);
				return d ? [bucketKey(d, 'day', timeZone)] : [];
			});
			if (keys.length)
				days = {
					min: keys.reduce((a, b) => (a < b ? a : b)),
					max: keys.reduce((a, b) => (a > b ? a : b))
				};
		}
		// An ID column: count what repeats, the one find a checklist of uniques can't show.
		let unique: { values: number; rows: number; distinct: number } | undefined;
		if (kind === 'other' && isMostlyUnique(values.length, pool.length)) {
			const repeated = values.filter((v) => v.key !== '' && v.count > 1);
			unique = {
				values: repeated.length,
				rows: repeated.reduce((n, v) => n + v.count, 0),
				distinct: values.length
			};
		}
		return { kind, values, range, days, unique };
	});

	constructor(host: FiltersHost) {
		this.#host = host;
	}

	open(column: ColumnKey, x: number, y: number) {
		this.popup = { column, x, y };
	}

	/** Sets a column's filter, or drops it with `undefined`, a hinted one too. */
	set(column: ColumnKey, f: ColumnFilter | undefined) {
		if (f) this.all.set(column, f);
		else if (this.#host.hinted().has(column)) this.all.set(column, null);
		else this.all.delete(column);
	}

	/** Closes the popup; a filter left with nothing ticked goes with it. */
	close() {
		const c = this.popup?.column;
		const f = c && this.active.get(c);
		if (c && f && filtersNothing(f)) this.set(c, undefined);
		this.popup = undefined;
	}

	/** A filter in words, its values as the column shows them. */
	describe(c: ColumnKey, f: ColumnFilter): string {
		const format = this.#host.format();
		const rows = this.#host.rows();
		return describeFilter(
			f,
			(n) => n.toLocaleString(format.locale),
			(day) => bucketLabel(day, 'day', format.locale),
			(key) => {
				const r = rows.find((r) => valueKey(r.cells[c]) === key);
				return r && isPrimitive(r.cells[c])
					? this.#host.shown(c, r.cells[c], r.cells)
					: key;
			},
			f.kind === 'values' ? columnValueKeys(rows, c) : undefined
		);
	}
}
