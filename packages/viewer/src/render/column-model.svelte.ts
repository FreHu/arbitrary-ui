/* eslint-disable svelte/prefer-svelte-reactivity -- the Maps and Sets here are derived values, built whole and never changed in place */
import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { firstSample } from '@arbitrary-ui/core/infer/sample';
import {
	addConvertedColumns,
	detectRateField,
	withConversions,
	type Conversion
} from '@arbitrary-ui/core/infer/convert';
import type { Extent } from '@arbitrary-ui/core/infer/guards';
import {
	EACH,
	type ColorScale,
	type FieldOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import {
	asLabel,
	keyLabel,
	prefixNeeded,
	type Label
} from '@arbitrary-ui/core/infer/keys';
import {
	addProjectedColumns,
	projectionsFromOptions,
	isDurationPath,
	listLabel,
	listProjection,
	timeLabel,
	timeProjection,
	withProjections as orderWithProjections
} from '@arbitrary-ui/core/infer/project';
import {
	isComparedColumn,
	KEY_COLUMN,
	NOTE_COLUMN,
	VALUE_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	commonFields,
	MEASURE_KINDS,
	numericRange,
	itemCount,
	scaledAmount,
	percentScaleOf,
	clockReadingOf,
	rangePosition,
	type Aggregate,
	type ColumnKind,
	sampleOf
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	type DateFormat,
	formatDerived
} from '@arbitrary-ui/core/infer/values';
import { moneyOf } from '@arbitrary-ui/core/infer/money';
import { odataColumns } from '@arbitrary-ui/core/infer/odata';
import { own } from '@arbitrary-ui/core/infer/record';
import { optionsAt, missingColumnsTitle, type RenderSettings } from './context';
import { scaleFill, scaleLayer } from './scale';
import { clamp01 } from './clamp';
import {
	addablePaths,
	optionsForColumn,
	firstFilled,
	orderFromOptions,
	isDateColumn,
	kindFromFirst,
	mixedChipColumns,
	pinnedToEdges,
	rareColumns,
	SAMPLE_ROWS,
	type OptionsContext,
	type PinSide
} from './table-columns';
import { signedChange } from './comparison';
import { fieldKind, type FieldKind } from './field-kinds';
import { aggregateLabel, type Delta } from './table-view';

/** Holds what a table hands its columns: its data and options, and where it sits in the document. */
export interface ColumnModelHost {
	/** Holds the rows as given, before projections and conversions. */
	rows: () => Row[];
	/** Holds the data's own columns. */
	columns: () => ColumnKey[];
	fieldOptions: () => FieldOptions | undefined;
	path: () => Path;
	/** Layers options over the resolved ones, e.g. a grouped view's already-converted sums. */
	overrides: () => Record<string, FieldOptions> | undefined;
	pivot: () => PivotKind | false;
	/** Gives header names to synthetic columns, e.g. a grouped view's counts. */
	labels: () => Record<string, string> | undefined;
	settings: RenderSettings;
	/** Holds this table's place in the document (see layoutKey): what the reader changed is kept under it. */
	layout: string;
}

/**
 * Holds a table's columns: the data's, fields pulled up, money converted; which show, in what order,
 * pinned or as details; their options, labels, kinds and ranges; and what the reader changed of
 * them from the menu, over the options. Works on all the rows, never on what a search or filter
 * leaves, so a column doesn't change as the reader narrows the rows.
 */
export class ColumnModel {
	#host: ColumnModelHost;

	/**
	 * Projected columns pull a nested field up into the table, e.g. `customer.name`. They come
	 * from dotted paths in a `columns` option or from the right-click menu.
	 */
	userProjections = $state<string[]>([]);
	/** Holds menu choices of date style per column, layered over the options. */
	readonly userDateFormats = new SvelteMap<string, DateFormat>();
	/** Holds menu choices; `null` turns off a conversion that came from an option. */
	readonly userConversions = new SvelteMap<string, Conversion | null>();
	/** Marks a column hidden (`true`) or shown from the menu, over the options, and the rare-column rule. */
	readonly userHidden: SvelteMap<string, boolean>;
	/** Holds pins from the menu; an option's `pinned` otherwise, and a comparison's key column. */
	readonly userPins: SvelteMap<string, PinSide | false>;
	/** Holds detail columns from the menu; an option's `detail` otherwise. */
	readonly userDetails: SvelteMap<string, boolean>;
	/** Holds the widths in px a column's edge was dragged to; `null`, fitted to its content by a double-click. */
	readonly userWidths: SvelteMap<string, number | null>;
	/** Holds how many cards the reader set side by side, over the `cardsPerRow` option. */
	userCardsPerRow = $state<number>();
	/** Holds menu choices; `null` turns off an aggregate that came from an option. */
	readonly userAggregates = new SvelteMap<string, Aggregate | null>();
	/** Holds color scales from the menu; `null` turns off one an option set. */
	readonly userScales = new SvelteMap<string, ColorScale | null>();
	/**
	 * Holds the data's own columns that few rows fill, hidden to start with (rareColumns); added ones
	 * (conversions, projections) aren't in the rows yet.
	 */
	readonly #rare: Set<ColumnKey>;
	/** Holds the columns of OData's own fields, hidden to start with (odataColumns). */
	readonly #odata: Set<ColumnKey>;

	constructor(host: ColumnModelHost) {
		this.#host = host;
		const saved = untrack(() => host.settings.layouts.get(host.layout));
		this.userProjections = saved?.projections ?? [];
		this.userHidden = new SvelteMap(saved?.hidden);
		this.userPins = new SvelteMap(saved?.pins);
		this.userDetails = new SvelteMap(saved?.details);
		this.userWidths = new SvelteMap(saved?.widths);
		this.userCardsPerRow = saved?.cardsPerRow;
		// A log's rare field is often the one it was opened for: `err` on the lines that failed.
		this.#rare = untrack(
			() =>
				new Set(
					host.settings.log
						? []
						: rareColumns(firstSample(host.rows()), host.columns())
				)
		);
		this.#odata = untrack(
			() => new Set(odataColumns(firstSample(host.rows()), host.columns()))
		);
		// Kept outside the table, so it survives the table being closed and opened again.
		$effect(() => {
			host.settings.layouts.set(host.layout, {
				projections: this.userProjections,
				hidden: [...this.userHidden],
				pins: [...this.userPins],
				details: [...this.userDetails],
				widths: [...this.userWidths],
				cardsPerRow: this.userCardsPerRow
			});
		});
	}

	/** Resolves the per-column option for "any row" so index-specific rules don't hit whole columns. */
	resolveColumnOptions = (c: ColumnKey): FieldOptions | undefined => {
		const resolved =
			c === KEY_COLUMN || c === VALUE_COLUMN
				? undefined
				: optionsAt(this.#host.settings, [...this.#host.path(), EACH, c]);
		const extra = this.#host.overrides()?.[c];
		return extra ? { ...resolved, ...extra } : resolved;
	};

	readonly projections = $derived.by(() =>
		projectionsFromOptions(
			this.#host.fieldOptions(),
			this.#host.columns(),
			this.userProjections
		)
	);

	/** Lists the projections pulled up by the options rather than the menu. */
	readonly projectionsFromOptions: string[] = $derived.by(() => {
		const fieldOptions = this.#host.fieldOptions();
		return [...(fieldOptions?.columns ?? []), ...(fieldOptions?.add ?? [])];
	});

	readonly projected = $derived.by(() =>
		addProjectedColumns(this.#host.rows(), this.projections)
	);

	readonly withProjections = $derived.by(() =>
		orderWithProjections(this.#host.columns(), this.projections)
	);

	/** Finds the object a projected cell came from, so its siblings (e.g. `currency`) apply. */
	parentOf = (row: Row, c: ColumnKey) =>
		this.projected.parents.get(row.key)?.get(c) ?? row.cells;

	/** Formats a joined list's items, each like its field; returns undefined for other cells. */
	listShown = (row: Row, c: ColumnKey): string | undefined => {
		const values = this.projected.items.get(row.key)?.get(c);
		const list = values && listProjection(c);
		if (!list) return undefined;
		const field = list.field.at(-1);
		const parent = this.parentOf(row, c);
		const format = this.#host.settings.format;
		return values
			.map((v) => formatValue(field, v, parent, format).text)
			.join(', ');
	};

	readonly baseOptions = $derived(
		new Map<string, FieldOptions | undefined>(
			this.withProjections.map((c) => {
				const fieldOptions = this.resolveColumnOptions(c);
				// Time between dates comes out in milliseconds: shown as a duration, "1.5 d".
				return [
					c,
					isDurationPath(c)
						? {
								format: 'duration' as const,
								sourceUnit: 'ms' as const,
								...fieldOptions
							}
						: fieldOptions
				];
			})
		)
	);

	/** Tells whether a column's first values format as dates. */
	isDateColumn = (c: ColumnKey): boolean =>
		isDateColumn(
			this.rows,
			c,
			this.#host.settings.format,
			this.baseOptions.get(c)
		);

	conversionOf = (c: ColumnKey) =>
		this.userConversions.has(c)
			? (this.userConversions.get(c) ?? undefined)
			: this.baseOptions.get(c)?.convert;

	readonly conversions = $derived(
		new Map(
			this.withProjections.flatMap((c) => {
				const conv = this.conversionOf(c);
				return conv ? [[c, conv] as [string, Conversion]] : [];
			})
		)
	);

	/** Each conversion adds a column beside its source, e.g. `amount_EUR`; the source is left as is. */
	readonly converted = $derived(
		addConvertedColumns(this.projected.rows, this.conversions)
	);

	/** Holds every row, with its pulled-up fields and converted amounts. */
	readonly rows = $derived(this.converted.rows);
	readonly convertedFrom = $derived(
		new Map([...this.converted.columns].map(([src, key]) => [key, src]))
	);

	readonly allColumns = $derived(
		withConversions(this.withProjections, this.converted.columns)
	);

	/** Holds the columns whose namespace prefix their heading keeps, as another column has the same name without it. */
	readonly #keepPrefix = $derived(prefixNeeded(this.allColumns));

	readonly mixedChips = $derived.by(() =>
		mixedChipColumns(
			this.#host.rows().slice(0, SAMPLE_ROWS),
			this.withProjections,
			(c) => this.baseOptions.get(c),
			this.#host.settings.format
		)
	);

	readonly columnOptions = $derived.by(() => {
		const o: OptionsContext = {
			pivot: this.#host.pivot(),
			format: this.#host.settings.format,
			base: (c) => this.baseOptions.get(c),
			resolve: this.resolveColumnOptions,
			mixedChips: this.mixedChips,
			dateStyle: (c) => this.userDateFormats.get(c),
			convertedFrom: this.convertedFrom,
			conversions: this.conversions
		};
		const rows = firstSample(this.#host.rows());
		return new Map(
			this.allColumns.map((c) => [
				c as string,
				clockReadingOf(
					rows,
					c,
					percentScaleOf(rows, c, o.format, optionsForColumn(c, o))
				)
			])
		);
	});

	/** Formats `v` as column `c` shows its values: the reader's format and the column's options; `cells` is its row, for the fields beside it. */
	formatted(c: ColumnKey, v: unknown, cells?: unknown) {
		return formatValue(
			c,
			v,
			cells,
			this.#host.settings.format,
			this.columnOptions.get(c)
		);
	}

	/** GraphQL's `__typename` with one value in every row read says nothing a column should repeat. */
	readonly #sameTypename = $derived.by(() => {
		const rows = firstSample(this.#host.rows());
		const first = rows[0]?.cells.__typename;
		return rows.every((r) => r.cells.__typename === first);
	});

	/** Lists the table's columns, in option order, hidden ones too (see isHidden): the column menu lists them all. */
	readonly available = $derived.by(() => {
		const fieldOptions = this.#host.fieldOptions();
		const ordered = orderFromOptions(
			this.allColumns,
			fieldOptions?.columns,
			this.converted.columns,
			fieldOptions?.order
		);
		return ordered.filter(
			(c) =>
				// A .NET `$id` only exists for `$ref`s to find; links name their target instead.
				!(c === '$id' && this.#host.settings.ids.size)
				&& !(c === '__typename' && this.#sameTypename)
		);
	});

	/**
	 * Tells whether a column starts hidden before anyone picks: few rows fill it (rareColumns), or it
	 * holds OData's own fields (odataColumns).
	 */
	startsHidden = (c: ColumnKey) => this.#rare.has(c) || this.#odata.has(c);
	/** Tells whether a column is hidden: by the menu, else by the options, else as it starts. Listed in the menu either way. */
	isHidden = (c: ColumnKey) =>
		this.userHidden.get(c)
		?? this.columnOptions.get(c)?.hidden
		?? this.startsHidden(c);

	/** Tells whether a column is shown in full on a line under each row instead of in a column of its own. */
	isDetail = (c: ColumnKey) =>
		this.userDetails.get(c)
		?? this.columnOptions.get(c)?.detail
		?? this.#host.fieldOptions()?.cards
		?? false;

	pinSide = (c: ColumnKey): PinSide | undefined => {
		if (this.isDetail(c)) return undefined;
		const p =
			this.userPins.get(c)
			?? this.columnOptions.get(c)?.pinned
			?? (this.#host.pivot() && c === KEY_COLUMN ? 'start' : undefined);
		return p || undefined;
	};

	/**
	 * Lists every column, detail ones last: search, sorting and filters see them all, while the header
	 * and the cells stop before the details (see `details`), so indexes into this stay aligned.
	 */
	readonly columns = $derived.by(() => {
		const ordered = pinnedToEdges(
			this.available.filter((c) => !this.isHidden(c)),
			this.pinSide
		);
		return [
			...ordered.filter((c) => !this.isDetail(c)),
			...ordered.filter(this.isDetail)
		];
	});

	readonly details = $derived(this.columns.filter(this.isDetail));
	/** Tells whether every shown column sits below its row, so each row reads as a card of fields. */
	readonly cards = $derived(
		this.columns.length > 0 && this.details.length === this.columns.length
	);

	/** Holds, per detail column, the kind its icon shows: its first filled value's, the same in every row. */
	readonly detailKinds = $derived.by(
		() =>
			new Map(
				this.details.map((c) => {
					const r = firstFilled(this.rows, c);
					return [
						c,
						r
							&& fieldKind(
								c,
								r.cells[c],
								r.cells,
								this.#host.settings.format,
								this.columnOptions.get(c)
							)
					];
				})
			)
	);

	/** Finds the kind of value a column holds, as its icon shows it: its first filled value's. */
	fieldKindOf(c: ColumnKey): FieldKind | undefined {
		const r = firstFilled(this.rows, c);
		return (
			r
			&& fieldKind(
				c,
				r.cells[c],
				r.cells,
				this.#host.settings.format,
				this.columnOptions.get(c)
			)
		);
	}

	/** Remembers the detail choices from before cards were turned on, for turning them off again. */
	#beforeCards: [string, boolean][] | undefined;

	/** Turns cards on (every shown column a detail) or off (the choices from before, else every one a column). */
	setCards = (on: boolean) => {
		if (on) {
			this.#beforeCards = [...this.userDetails];
			for (const c of this.columns) this.userDetails.set(c, true);
			return;
		}
		const before = this.#beforeCards;
		this.#beforeCards = undefined;
		if (before) {
			this.userDetails.clear();
			for (const [c, detail] of before) this.userDetails.set(c, detail);
		}
		// Options that make every column a detail would leave the cards on.
		if (this.cards)
			for (const c of this.columns) this.userDetails.set(c, false);
	};

	/** Cycles a column: hidden → shown as a detail; a detail → a column; a column → a detail. */
	toggleDetail = (c: ColumnKey) => {
		if (this.isHidden(c)) {
			this.userHidden.set(c, false);
			this.userDetails.set(c, true);
		} else this.userDetails.set(c, !this.isDetail(c));
	};

	readonly pinnedStartCount = $derived(
		this.columns.filter((c) => this.pinSide(c) === 'start').length
	);

	readonly pinnedEndCount = $derived(
		this.columns.filter((c) => this.pinSide(c) === 'end').length
	);

	readonly hiddenCount = $derived(this.available.length - this.columns.length);
	/** Lists the hidden columns' headings, in the menu's order. */
	readonly hiddenLabels = $derived(
		this.available.filter(this.isHidden).map((c) => this.labelOf(c))
	);

	aggLabel = (fn: Aggregate, c: ColumnKey) =>
		aggregateLabel(fn, this.kindOf(c) === 'date');

	scaleOf = (c: ColumnKey): ColorScale | undefined =>
		this.userScales.has(c)
			? (this.userScales.get(c) ?? undefined)
			: this.columnOptions.get(c)?.scale;

	/** Gives a cell's color by value (see scale.ts), for the cells of a column with a scale. */
	cellScale = (
		c: ColumnKey,
		v: unknown,
		at: number | undefined,
		range: Extent | undefined
	): string | undefined => {
		const scale = this.scaleOf(c);
		if (!scale || at === undefined || !range) return undefined;
		const n = scaledAmount(v);
		if (n === undefined) return undefined;
		return scaleLayer(scaleFill(scale, n, at, range));
	};

	aggregateOf = (c: ColumnKey) => {
		if (this.userAggregates.has(c)) return this.userAggregates.get(c);
		// The option's total moved to the converted column; summing mixed currencies is noise.
		if (this.converted.columns.has(c)) return undefined;
		// In a pivot, how many keys each column fills is the first question.
		if (this.#host.pivot() === 'missing' && isComparedColumn(c))
			return this.columnOptions.get(c)?.aggregate ?? 'count';
		return this.columnOptions.get(c)?.aggregate;
	};

	readonly rateField = $derived.by(() => detectRateField(this.#host.rows()));

	#ownLabel(c: ColumnKey) {
		if (c === KEY_COLUMN) return t('table.key');
		if (c === VALUE_COLUMN) return t('table.value');
		if (c === NOTE_COLUMN) return t('table.note');
	}

	/** Finds the heading the caller gives a field, its own entry only: never one every object inherits. */
	#givenLabel(k: string): string | undefined {
		const labels = this.#host.labels();
		return labels && own(labels, k);
	}

	/** Finds a column's heading: given by the caller, ours, a derived column's, or its option's or key's. */
	labelOf = (c: ColumnKey): Label => {
		const given =
			this.#givenLabel(c) ?? this.#ownLabel(c) ?? this.#derivedLabel(c);
		return given === undefined
			? keyLabel(
					c,
					this.#host.settings.format,
					this.columnOptions.get(c)?.label,
					this.#keepPrefix.has(c)
				)
			: asLabel(given);
	};

	/** Finds a field's heading as its own column would show it, the aui file's labels included. */
	#fieldLabel = (k: string) =>
		this.#givenLabel(k)
		?? keyLabel(
			k,
			this.#host.settings.format,
			this.baseOptions.get(k)?.label,
			this.#keepPrefix.has(k)
		);

	/** Finds a list or time projection's own heading, unless an option names it or names are shown raw. */
	#derivedLabel(c: ColumnKey): string | undefined {
		if (
			this.columnOptions.get(c)?.label
			|| this.#host.settings.format.keys === 'names'
		)
			return undefined;
		const list = listProjection(c);
		if (list) return listLabel(list, this.#fieldLabel);
		const time = timeProjection(c);
		if (time) return timeLabel(time, this.#fieldLabel);
	}

	/** Drops a column the menu pulled up. */
	removeProjection(column: ColumnKey) {
		this.userProjections = this.userProjections.filter((p) => p !== column);
	}

	/** Lists the fields `column` can lend the table, ticked while shown as columns. */
	addableFields(column: ColumnKey) {
		const paths = addablePaths(
			this.#host.rows(),
			this.#host.columns(),
			column,
			this.isDateColumn
		);
		return paths.map((p) => {
			const present = this.projections.includes(p) && !this.isHidden(p);
			const detail = present && this.isDetail(p);
			const shown = present && !detail;
			const list = listProjection(p);
			const time = timeProjection(p);
			let groups: string[] = [];
			let label: string;
			if (list) {
				groups = list.list.slice(1).map((k) => this.#fieldLabel(k));
				const field = list.field.length
					? this.#fieldLabel(list.field.at(-1)!)
					: '';
				if (list.of === 'list') {
					groups = [
						...groups,
						...list.field.slice(0, -1).map((k) => this.#fieldLabel(k))
					];
					label = field;
				} else if (list.of === 'sum')
					label = t('table.sumOf', { column: field });
				else if (list.of === 'span') label = t('table.fieldSpan', { field });
				else label = t('table.countOfItems');
			} else if (time) {
				label =
					time.of === 'since'
						? t('table.timeSincePrevious')
						: t('table.timeUntil', {
								field: this.#fieldLabel(time.to)
							});
			} else {
				const parts = p.slice(column.length + 1).split('.');
				groups = parts.slice(0, -1).map((k) => this.#fieldLabel(k));
				label = this.#fieldLabel(parts.at(-1)!);
			}
			const show = () => {
				this.userHidden.set(p, false);
				if (!this.projections.includes(p))
					this.userProjections = [...this.userProjections, p];
			};
			return {
				label,
				groups,
				shown,
				detail,
				calculated: !!list || !!time,
				toggle: () => {
					if (detail) {
						this.userDetails.set(p, false);
						return;
					}
					if (shown) {
						if (this.userProjections.includes(p)) this.removeProjection(p);
						else this.userHidden.set(p, true);
						return;
					}
					this.userDetails.set(p, false);
					show();
				},
				toggleDetail: () => {
					if (!present) {
						show();
						this.userDetails.set(p, true);
						return;
					}
					this.userDetails.set(p, !detail);
				}
			};
		});
	}

	readonly headers = $derived(this.columns.map(this.labelOf));
	/** Lists the schema's required columns that no row holds: no cell can carry their flag. */
	readonly missingColumns = $derived.by(() =>
		this.#host.pivot()
			? undefined
			: missingColumnsTitle(
					this.#host.settings,
					this.#host.path(),
					this.columns.map(String)
				)
	);

	/** Works out, per column, what its totals can be (see aggregatesFor), from its first filled value. */
	readonly #kinds = $derived.by(
		() =>
			new Map(
				this.available.map((c) => [
					c,
					kindFromFirst(
						this.rows,
						c,
						this.#host.settings.format,
						this.columnOptions.get(c)
					)
				])
			)
	);

	kindOf = (c: ColumnKey): ColumnKind => this.#kinds.get(c) ?? 'other';

	/** Decides, per shown column, whether it holds amounts: right-aligned, colored, charted. */
	readonly numeric = $derived(
		this.columns.map((c) => {
			const f = this.columnOptions.get(c)?.format;
			if (f) return MEASURE_KINDS.has(f);
			let nums = 0;
			let filled = 0;
			let money = 0;
			let first: Row | undefined;
			for (const r of this.rows.slice(0, SAMPLE_ROWS)) {
				const v = r.cells[c];
				if (v === null || v === undefined) continue;
				filled++;
				if (moneyOf(v)) money++;
				else if (typeof v === 'number' || typeof v === 'bigint') {
					nums++;
					first ??= r;
				}
			}
			// Money objects (`{ amount, currencyCode }`) line up like amounts.
			if (filled && money / filled > 0.8) return true;
			if (!first || nums / filled <= 0.8) return false;
			// Epoch timestamps are numbers but read as dates, left-aligned like other dates.
			return this.formatted(c, first.cells[c], first.cells).kind !== 'date';
		})
	);

	/**
	 * Explains, per shown column, why its values show only as written, when they may mean more (a duration
	 * without a unit): its heading says so once, rather than every cell. Judged on the first value.
	 */
	readonly unclear = $derived(
		this.columns.map((c) => {
			const r = this.rows.find(
				(x) => x.cells[c] !== null && x.cells[c] !== undefined
			);
			return r ? this.formatted(c, r.cells[c], r.cells).unclear : undefined;
		})
	);

	/**
	 * Holds the range per numeric column, over all rows so a cell's color doesn't shift between pages.
	 * A column with a color scale and no numbers ranges over its lists' counts (a group's items).
	 */
	readonly ranges = $derived(
		this.columns.map((c, i) => {
			if (this.numeric[i]) return numericRange(this.rows, c);
			return this.scaleOf(c)
				? numericRange(this.rows, c, itemCount)
				: undefined;
		})
	);

	/** Finds what a column's color runs over: its `range` option (a schema's minimum and maximum), else its values. */
	readonly colorRanges = $derived(
		this.columns.map((c, i) => {
			const r = this.columnOptions.get(c)?.range;
			return r && this.ranges[i] ? { min: r[0], max: r[1] } : this.ranges[i];
		})
	);

	/** Finds a value's place in its column's color range, held to it: data past a schema's bounds stays at an end. */
	colorPosition = (v: unknown, i: number) => {
		const p = rangePosition(v, this.colorRanges[i]);
		return p === undefined ? undefined : clamp01(p);
	};

	/** Formats how much a number moved, signed, as `c` formats values; none when it didn't. */
	signed = (
		c: ColumnKey | 'count',
		old: unknown,
		now: unknown,
		cells?: Record<string, unknown>
	): Delta | undefined =>
		signedChange(old, now, (size) =>
			c === 'count'
				? formatValue(c, size, cells, this.#host.settings.format).text
				: formatDerived(
						c,
						size,
						sampleOf(this.rows, c),
						cells,
						this.#host.settings.format,
						this.columnOptions.get(c)
					).text
		);

	/**
	 * Finds a money column whose rows don't share one currency, so its sums add unlike amounts. Judged on
	 * the rows that are summed: filtered to EUR, a column of mixed currencies sums plainly.
	 */
	mixedMoney = (c: ColumnKey, of: Row[]): boolean => {
		if (of.length === 0) return false;
		const format = this.#host.settings.format;
		const fieldOptions = this.columnOptions.get(c);
		const probe = 1;
		// Only rows state a currency the column as a whole doesn't share; the probe is no amount.
		const shared = formatValue(
			c,
			probe,
			commonFields(of),
			format,
			fieldOptions
		);
		const first = formatValue(c, probe, of[0].cells, format, fieldOptions);
		return first.kind === 'money' && shared.kind !== 'money';
	};
}
