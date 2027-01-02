import {
	bucketLabel,
	momentLabel,
	periodKey
} from '@arbitrary-ui/core/infer/shapes/buckets';
import {
	applyFilters,
	columnValueKeys,
	describeFilter,
	emptyCounts,
	filtersNothing,
	isMostlyUnique,
	leaveOut,
	optionFromFilter,
	toggleValues,
	valueCounts,
	valueKey,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import type { TextAmounts } from '@arbitrary-ui/core/infer/shown-amounts';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { extent, isEmpty, type Extent } from '@arbitrary-ui/core/infer/guards';
import {
	isPrimitive,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	itemCount,
	numericRange,
	type ColumnKind,
	rangeReader,
	sampleOf,
	type ColumnReads,
	inOneUnit,
	rowNumber
} from '@arbitrary-ui/core/infer/table';
import { shownNumber } from '@arbitrary-ui/core/infer/values/multiplier';
import {
	type FormatOptions,
	formatDerived
} from '@arbitrary-ui/core/infer/values';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import {
	valueDistribution,
	type ValueDistribution
} from '@arbitrary-ui/core/infer/value-distribution';

/** Holds what a table hands its column filters: its columns and rows, and how it shows a value. */
export interface FiltersHost {
	/** Lists the columns the data has: a filter naming another (left from other data) is ignored. */
	available: () => ColumnKey[];
	/** Holds the rows before any filter. */
	rows: () => Row[];
	kindOf: (c: ColumnKey) => ColumnKind;
	/** Gives the options a range's limits are typed and shown by. */
	limitsBy: (c: ColumnKey) => FieldOptions | undefined;
	/** Lists what a range can filter by, the kind of most cells first. */
	offersOf: (c: ColumnKey) => readonly ColumnKind[];
	optionsOf: (c: ColumnKey) => FieldOptions | undefined;
	/** Gives what reads a column's cells as they show. */
	readsOf: (c: ColumnKey) => ColumnReads;
	format: () => FormatOptions;
	/** Formats a value as shown in its column: `true` as "Yes", a status as its chip's text. */
	shown: (c: ColumnKey, value: unknown, cells: Row['cells']) => string;
	/** Holds the filters the options shown give: the reader's are choices among them. */
	fromOptions: () => ReadonlyMap<ColumnKey, ColumnFilter>;
	/** Sets a column's `filter` option as the reader chose it; `null` takes the options' off. */
	choose: (c: ColumnKey, filter: FieldOptions['filter'] | null) => void;
	/** Undoes the filter the reader chose for a column: the options' own again, or that off where it is on. */
	putBack: (c: ColumnKey) => void;
}

/** Describes what the menu's filter line offers: see `filterItem`. */
export interface CellFilterLine {
	cell?: { value: string; only: () => void; without: () => void };
	filtered: string | undefined;
	clear: () => void;
}

/** Tells whether a limit on a column's amounts reads as they do: not where the column holds two kinds. */
export const labelsUnit = ({ mixed }: TextAmounts) => !mixed;

/** Builds the filters `keep` accepts, as a new map: derived each time, never changed in place. */
function only(
	filters: Iterable<readonly [ColumnKey, ColumnFilter]>,
	keep: (c: ColumnKey, f: ColumnFilter) => boolean
): ReadonlyMap<ColumnKey, ColumnFilter> {
	return new Map([...filters].filter(([c, f]) => keep(c, f)));
}

/*
 * Holds the header funnels' filters, one per column, and the popup that edits one. The popup offers
 * the values the other filters leave, like a spreadsheet's.
 */
export class ColumnFilters {
	/** Holds the popup, at the button or chip that opened it. */
	popup = $state<{ column: ColumnKey; x: number; y: number }>();
	/**
	 * Holds the filter of the popup's column while it is edited: one with nothing ticked yet is no
	 * option, so it lives here until the popup closes.
	 */
	#editing = $state<{ column: ColumnKey; filter: ColumnFilter | undefined }>();
	#host: FiltersHost;

	/** Holds the filters on columns this data has, as the options shown give them, the one being edited over them. */
	readonly active = $derived.by(() => {
		const editing = this.#editing;
		const fromOptions = [...this.#host.fromOptions()].filter(
			([c]) => c !== editing?.column
		);
		const own: [ColumnKey, ColumnFilter][] = editing?.filter
			? [[editing.column, editing.filter]]
			: [];
		return only([...fromOptions, ...own], (c) =>
			this.#host.available().includes(c)
		);
	});

	/** Lists the filters that actually narrow the rows: chips and blue funnels. */
	readonly shown = $derived(only(this.active, (_, f) => !filtersNothing(f)));
	/** Holds the rows every filter keeps: the pool of each column without a filter of its own. */
	readonly #kept = $derived.by(() => this.keep(this.#host.rows(), this.active));

	/** Keeps the rows `filters` keep, their dates read as this table shows them. */
	keep = (rows: Row[], filters: ReadonlyMap<ColumnKey, ColumnFilter>): Row[] =>
		applyFilters(
			rows,
			filters,
			this.#host.format().timeZone,
			this.#host.optionsOf,
			this.#host.format().locale
		);

	/** Keys a cell of column `c` as its checklist does. */
	#keyOf = (c: ColumnKey, cell: unknown) =>
		valueKey(cell, this.#host.optionsOf(c)?.title, this.#host.format().locale);

	/** Lists every value key column `c` holds. */
	#keysOf = (c: ColumnKey) =>
		columnValueKeys(
			this.#host.rows(),
			c,
			this.#host.optionsOf(c)?.title,
			this.#host.format().locale
		);

	/** Names the day a cell of column `c` shows, `yyyy-mm-dd`; undefined for one that shows no date. */
	#dayShown(c: ColumnKey, cell: unknown): string | undefined {
		const timeOf = shownTimes(c, this.#host.format(), this.#host.optionsOf(c));
		const time = timeOf(cell);
		return time === undefined ? undefined : periodKey(time, 'day');
	}

	/**
	 * Lists the rows column `c`'s filter menu offers values from: what every other filter keeps, as
	 * in a spreadsheet.
	 */
	poolFor(c: ColumnKey): Row[] {
		if (!this.active.has(c)) return this.#kept;
		const others = only(this.active, (k) => k !== c);
		return this.keep(this.#host.rows(), others);
	}

	/**
	 * Counts column `c` for the value distribution under its heading, over the same rows as its filter menu; what
	 * its own filter drops is counted apart.
	 */
	distributionOf(c: ColumnKey): ValueDistribution | undefined {
		const pool = this.poolFor(c);
		const own = this.active.get(c);
		const { timeZone, locale } = this.#host.format();
		// Plain lookups, read once here: nothing watches them change.
		const kept =
			own
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			&& new Set(this.keep(pool, new Map([[c, own]])));
		return valueDistribution(pool, c, this.#host.kindOf(c), {
			keeps: kept ? (r) => kept.has(r) : undefined,
			locale,
			timeZone,
			options: this.#host.optionsOf(c),
			all: this.#host.rows()
		});
	}

	/** Works out what the popup offers for its column. */
	readonly choices = $derived.by(() => {
		if (!this.popup) return undefined;
		const c = this.popup.column;
		const { locale } = this.#host.format();
		const pool = this.poolFor(c);
		// A list of objects reads "3 items": it filters by how many, from–to, as numbers do.
		const counted = pool.some((r) => itemCount(r.cells[c]) !== undefined);
		const kind = counted ? 'measure' : this.#host.kindOf(c);
		// Dates or amounts among mostly texts: from–to, above the checklist of the texts.
		const span = kind === 'other' ? this.#host.offersOf(c)[0] : kind;
		const values =
			kind === 'other'
				? valueCounts(
						pool,
						c,
						this.#host.optionsOf(c)?.title,
						locale,
						this.#host.readsOf(c).names
					)
				: [];
		let range: Extent | undefined;
		let days: { min: string; max: string } | undefined;
		const reads = this.#host.readsOf(c);
		if (span === 'measure')
			range = numericRange(
				reads.units ? inOneUnit(pool, c, reads) : pool,
				c,
				counted ? itemCount : rangeReader(reads)
			);
		if (span === 'date') {
			const timeOf = shownTimes(
				c,
				this.#host.format(),
				this.#host.optionsOf(c)
			);
			const span = extent(pool.flatMap((r) => timeOf(r.cells[c]) ?? []));
			if (span)
				days = {
					min: periodKey(span.min, 'day'),
					max: periodKey(span.max, 'day')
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
		return {
			kind,
			span,
			limits: this.#host.limitsBy(c),
			values,
			range,
			days,
			unique,
			empties: emptyCounts(pool, c)
		};
	});

	constructor(host: FiltersHost) {
		this.#host = host;
	}

	open(column: ColumnKey, x: number, y: number) {
		this.popup = {
			column,
			x,
			y
		};
	}

	/**
	 * Sets a column's filter, or drops it with `undefined`, one the options set too: the reader's choice
	 * of its `filter` option. The popup's column keeps it as set until the popup closes.
	 */
	set(column: ColumnKey, f: ColumnFilter | undefined) {
		if (this.popup?.column === column) this.#editing = { column, filter: f };
		const option =
			f
			&& optionFromFilter(
				f,
				this.#keysOf(column),
				this.#host.optionsOf(column)?.reading
			);
		this.#host.choose(column, option ?? null);
	}

	/**
	 * Sets a column's filter as a click on a chart's bar gives it; `undefined`, a second click on the same
	 * bar, undoes it: the file's own filter shows again.
	 */
	toggle(column: ColumnKey, f: ColumnFilter | undefined) {
		if (f) this.set(column, f);
		else this.#host.putBack(column);
	}

	/** Closes the popup; a filter left with nothing ticked goes with it. */
	close() {
		const c = this.popup?.column;
		const f = c && this.active.get(c);
		this.#editing = undefined;
		if (c && f && filtersNothing(f)) this.set(c, undefined);
		this.popup = undefined;
	}

	/**
	 * Builds the column's line in the right-click menu: filtering to the right-clicked value or away
	 * from it, and clearing what the column has. Undefined for a column this data lacks.
	 */
	menuLine(
		column: ColumnKey,
		cell: unknown,
		cells: Row['cells'] | undefined
	): CellFilterLine | undefined {
		if (!this.#host.available().includes(column)) return undefined;
		const current = this.shown.get(column);
		const line = {
			filtered: current && this.describe(column, current),
			clear: () => this.set(column, undefined)
		};
		if (!cells) return line;
		const kind = this.#host.kindOf(column);
		// A number or date column has no checklist to hold its empty cells: the presets do.
		if ((kind === 'measure' || kind === 'date') && isEmpty(cell))
			return {
				...line,
				cell: {
					value: t('common.empty'),
					only: () => this.set(column, { kind: 'empty' }),
					without: () => this.set(column, { kind: 'notEmpty' })
				}
			};
		// A bigint is matched as the exact value it is below: a range of doubles would take its neighbours too.
		if (kind === 'measure' && typeof cell !== 'bigint') {
			const n = rowNumber(column, this.#host.readsOf(column))({ cells });
			if (n === undefined) return line;
			return {
				...line,
				cell: {
					value: this.#host.shown(column, cell, cells),
					only: () =>
						this.set(column, {
							kind: 'range',
							min: n,
							max: n
						}),
					without: () => this.set(column, leaveOut(current, n))
				}
			};
		}
		if (kind === 'date') {
			const day = this.#dayShown(column, cell);
			if (day === undefined) return line;
			const { locale } = this.#host.format();
			return {
				...line,
				cell: {
					value: bucketLabel(day, 'day', locale),
					only: () =>
						this.set(column, {
							kind: 'dates',
							from: day,
							to: day
						}),
					without: () => this.set(column, leaveOut(current, day))
				}
			};
		}
		const key = this.#keyOf(column, cell);
		const all = this.#keysOf(column);
		let value: string = key;
		if (key === '') value = t('common.empty');
		else if (isPrimitive(cell)) value = this.#host.shown(column, cell, cells);
		return {
			...line,
			cell: {
				value,
				only: () =>
					// A filter is replaced whole, never changed in place.
					// eslint-disable-next-line svelte/prefer-svelte-reactivity
					this.set(column, { kind: 'values', keep: new Set([key]) }),
				// Adds to what the column already leaves out; if that would leave nothing, all but this.
				without: () => {
					const left = toggleValues(current, all, [key], false);
					this.set(
						column,
						left && filtersNothing(left)
							? toggleValues(undefined, all, [key], false)
							: left
					);
				}
			}
		};
	}

	/** Words a filter, its values as shown in the column. */
	describe(c: ColumnKey, f: ColumnFilter): string {
		const format = this.#host.format();
		const rows = this.#host.rows();
		const options = this.#host.optionsOf(c);
		// Of a column of lengths written as text, the file has no number a limit could be: it reads as they do.
		// Over two kinds, which the filter keeps each by its own number, a limit is a plain number.
		const reads = this.#host.readsOf(c);
		const beside = reads.units?.all;
		const sample =
			f.kind === 'range'
			&& (beside ?? (reads.amounts && labelsUnit(reads.amounts)))
				? sampleOf(rows, c, reads)
				: undefined;
		return describeFilter(
			f,
			// As its cells show it: a limit of 1234 on a column written in thousands reads 1,234,000.
			(n) =>
				sample
					? formatDerived(
							c,
							n,
							sample,
							undefined,
							format,
							beside ? beside.options(options) : options
						).text
					: formatCount(shownNumber(n, this.#host.limitsBy(c)), format.locale),
			(bound) => momentLabel(bound, format.locale),
			(key) => {
				const r = rows.find((r) => this.#keyOf(c, r.cells[c]) === key);
				return r && isPrimitive(r.cells[c])
					? this.#host.shown(c, r.cells[c], r.cells)
					: key;
			},
			f.kind === 'values' ? this.#keysOf(c) : undefined,
			format.locale
		);
	}
}
