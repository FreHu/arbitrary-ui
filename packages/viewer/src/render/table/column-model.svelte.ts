/* eslint-disable svelte/prefer-svelte-reactivity -- the Maps and Sets here are derived values, built whole and never changed in place */
import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { firstSample } from '@arbitrary-ui/core/infer/sample.svelte';
import {
	addConvertedColumns,
	detectRateField,
	withConversions,
	type Conversion
} from '@arbitrary-ui/core/infer/values/convert';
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
	fillAddedColumns,
	addedColumnsFromOptions,
	listLabel,
	listPathOf,
	withAddedColumns as orderWithAddedColumns
} from '@arbitrary-ui/core/infer/added-columns';
import {
	dateOffers,
	listOffers,
	offerFormula,
	type FormulaOffer
} from '@arbitrary-ui/core/infer/added-formulas';
import {
	columnKey,
	isComparedColumn,
	KEY_COLUMN,
	NOTE_COLUMN,
	REST,
	VALUE_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row,
	type RowKey
} from '@arbitrary-ui/core/infer/shape';
import {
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
import { moneyOf } from '@arbitrary-ui/core/infer/values/money';
import { own } from '@arbitrary-ui/core/infer/record';
import {
	computeColumns,
	placeComputed
} from '@arbitrary-ui/core/infer/formula/table';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	optionsAt,
	missingColumnsTitle,
	type RenderSettings
} from '../context';
import { scaleFill, scaleLayer } from './scale';
import { clamp01 } from '../clamp';
import {
	addablePaths,
	optionsForColumn,
	firstFilled,
	inReaderOrder,
	orderFromOptions,
	isDateColumn,
	kindFromFirst,
	mixedChipColumns,
	pinnedToEdges,
	hiddenAtStart,
	SAMPLE_ROWS,
	type OptionsContext,
	type PinSide
} from './table-columns';
import { signedChange } from './comparison';
import { fieldKind, type FieldKind } from '../field-kinds';
import { aggregateLabel, type Delta } from './table-view';
import { mixesCurrencies } from './table-figures';

/** Holds what a table hands its columns: its data and options, and where it sits in the document. */
export interface ColumnModelHost {
	/** Holds the rows as given, before addedColumns and conversions. */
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
	/** Gives a comparison's changed cells, by row: what each held in the first file. */
	previous?: () => Map<RowKey, Record<string, unknown>> | undefined;
	/** Gives a comparison's changed items as the first file has them. */
	firstItems?: () => Map<RowKey, Record<string, unknown>> | undefined;
}

/**
 * Holds a table's columns: the data's, fields added from inside others, money converted; which show, in what order,
 * pinned or as details; their options, labels, kinds and ranges; and what the reader changed of
 * them from the menu, over the options. Works on all the rows, never on what a search or filter
 * leaves, so a column doesn't change as the reader narrows the rows.
 */
export class ColumnModel {
	#host: ColumnModelHost;

	/**
	 * Added columns bring a nested field into the table, e.g. `customer.name`. They come
	 * from dotted paths in a `columns` option or from the right-click menu.
	 */
	readerAddedColumns = $state<string[]>([]);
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
	/** Holds the order the reader dragged the columns into, by key; unset, the options' order holds. */
	/** Holds the reader's formulas by column name, over the `compute` option's; `null` removes one of its. */
	readonly userCompute: SvelteMap<string, string | null>;
	userOrder = $state<string[]>();
	/**
	 * Holds the data's own columns hidden to start with (hiddenAtStart); added ones (conversions,
	 * addedColumns) aren't in the rows yet.
	 */
	readonly #atStart: Set<ColumnKey>;

	constructor(host: ColumnModelHost) {
		this.#host = host;
		const saved = untrack(() => host.settings.layouts.get(host.layout));
		this.readerAddedColumns = saved?.addedColumns ?? [];
		this.userHidden = new SvelteMap(saved?.hidden);
		this.userPins = new SvelteMap(saved?.pins);
		this.userDetails = new SvelteMap(saved?.details);
		this.userWidths = new SvelteMap(saved?.widths);
		this.userCardsPerRow = saved?.cardsPerRow;
		this.userCompute = new SvelteMap(saved?.compute);
		this.userOrder = saved?.order;
		this.#atStart = untrack(() =>
			hiddenAtStart(
				firstSample(host.rows()),
				host.columns(),
				!!host.settings.log
			)
		);
		// Kept outside the table, so it survives the table being closed and opened again.
		$effect(() => {
			host.settings.layouts.set(host.layout, {
				addedColumns: this.readerAddedColumns,
				hidden: [...this.userHidden],
				pins: [...this.userPins],
				details: [...this.userDetails],
				widths: [...this.userWidths],
				cardsPerRow: this.userCardsPerRow,
				compute: [...this.userCompute],
				order: this.userOrder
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

	readonly addedColumns = $derived.by(() =>
		addedColumnsFromOptions(
			this.#host.fieldOptions(),
			this.#host.columns(),
			this.readerAddedColumns
		)
	);

	/** Lists the columns the options name, rather than the menu: the worked-out ones among them are added. */
	readonly addedColumnsFromOptions: string[] = $derived.by(() =>
		(this.#host.fieldOptions()?.columns ?? []).filter((c) => c !== REST)
	);

	readonly filled = $derived.by(() =>
		fillAddedColumns(this.#host.rows(), this.addedColumns)
	);

	readonly withAddedColumns = $derived.by(() =>
		orderWithAddedColumns(this.#host.columns(), this.addedColumns)
	);

	/** Finds the object an added cell came from, so its siblings (e.g. `currency`) apply. */
	parentOf = (row: Row, c: ColumnKey) =>
		this.filled.parents.get(row.key)?.get(c) ?? row.cells;

	/** Formats a joined list's items, each like its field; returns undefined for other cells. */
	listShown = (row: Row, c: ColumnKey): string | undefined => {
		const values = this.filled.items.get(row.key)?.get(c);
		const list = values && listPathOf(c);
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
			this.withAddedColumns.map((c) => [c, this.resolveColumnOptions(c)])
		)
	);

	/** Tells whether a column's first values format as dates. */
	isDateColumn = (c: ColumnKey): boolean =>
		isDateColumn(this.rows, c, this.#host.settings.format, this.#ownOptions(c));

	conversionOf = (c: ColumnKey) =>
		this.userConversions.has(c)
			? (this.userConversions.get(c) ?? undefined)
			: this.baseOptions.get(c)?.convert;

	readonly conversions = $derived(
		new Map(
			this.withAddedColumns.flatMap((c) => {
				const conv = this.conversionOf(c);
				return conv ? [[c, conv] as [string, Conversion]] : [];
			})
		)
	);

	/** Each conversion adds a column beside its source, e.g. `amount_EUR`; the source is left as is. */
	readonly converted = $derived(
		addConvertedColumns(this.filled.rows, this.conversions)
	);

	readonly #withConversions = $derived(
		withConversions(this.withAddedColumns, this.converted.columns)
	);

	/**
	 * Holds the table's formulas by column name: the `compute` option's, with the reader's over them,
	 * the reader's new ones last. Undefined when there are none.
	 */
	readonly compute = $derived.by(() => {
		const out: Record<string, string> = {
			...this.#host.fieldOptions()?.compute
		};
		for (const [name, formula] of this.userCompute)
			if (formula === null) delete out[name];
			else out[name] = formula;
		return Object.keys(out).length ? out : undefined;
	});

	/** Tells whether a computed column's formula came from the reader, not the options. */
	isReaderFormula = (name: string) =>
		this.userCompute.get(name) != null
		&& this.#host.fieldOptions()?.compute?.[name] === undefined;

	/** Sets a column's formula, renaming the column when `from` names its old name. */
	setFormula(name: string, formula: string, from?: string) {
		if (from !== undefined && from !== name) this.removeFormula(from);
		this.userCompute.set(name, formula);
	}

	/** Removes a computed column: the reader's is forgotten, the options' turned off. */
	removeFormula(name: string) {
		if (this.#host.fieldOptions()?.compute?.[name] === undefined)
			this.userCompute.delete(name);
		else this.userCompute.set(name, null);
	}

	/** Holds the columns the formulas work out, after the pulled-up and converted ones, which they can read. */
	readonly computed = $derived.by(() => {
		const compute = this.compute;
		if (!compute) return undefined;
		return computeColumns(
			this.converted.rows,
			this.#withConversions,
			compute,
			(c) => this.resolveColumnOptions(columnKey(c)),
			{ timeZone: this.#host.settings.format.timeZone }
		);
	});

	/**
	 * Works the formulas out again over the first file's version of each changed row, in a
	 * comparison: a computed value that differs joins `previous`, so it shows as changed as any cell
	 * does. Lists what failed only there: the files may differ in shape, and a formula that fits the
	 * second may not fit the first. Undefined outside a comparison or without formulas.
	 */
	readonly computedBefore = $derived.by(() => {
		const previous = this.#host.previous?.();
		const first = this.#host.firstItems?.();
		const computed = this.computed;
		const compute = this.compute;
		if (!previous || !first?.size || !computed?.columns.length || !compute)
			return undefined;
		// The second file's row with every data cell the first file's: a column only the second has
		// is empty here, as it was there. Converted and pulled-up cells stay the second file's.
		const own = this.#host.columns();
		const before = this.converted.rows
			.filter((r) => first.has(r.key))
			.map((r) => {
				const was = first.get(r.key)!;
				const cells = { ...r.cells };
				for (const c of own)
					if (c in was) cells[c] = was[c];
					else delete cells[c];
				return { key: r.key, cells };
			});
		const run = computeColumns(
			before,
			this.#withConversions,
			compute,
			(c) => this.resolveColumnOptions(columnKey(c)),
			{ timeZone: this.#host.settings.format.timeZone }
		);
		const after = new Map(computed.rows.map((r) => [r.key, r.cells]));
		// Built once per run and never changed: the $derived is what's reactive, not the map.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const merged = new Map(previous);
		for (const r of run.rows)
			for (const c of computed.columns) {
				const was = r.cells[c];
				if (stringify(was) === stringify(after.get(r.key)?.[c])) continue;
				merged.set(r.key, { ...merged.get(r.key), [c]: was });
			}
		// A mistake in a formula is the same on both sides, and already said: only failures count.
		return { previous: merged, problems: run.problems.filter((p) => !p.error) };
	});

	/** Holds each computed column's own options, a duration's format among them, as baseOptions does for the rest. */
	readonly #computedOptions = $derived(
		new Map(
			[...(this.computed?.kinds ?? [])].map(([c, kind]) => {
				const fieldOptions = this.resolveColumnOptions(columnKey(c));
				return [
					c,
					kind === 'duration'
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

	/** Gives a column's own options: the data's and pulled-up columns' from baseOptions, a computed one's from its kind. */
	#ownOptions(c: string): FieldOptions | undefined {
		return this.baseOptions.get(c) ?? this.#computedOptions.get(c);
	}

	/** Holds every row, with its pulled-up fields, converted amounts and computed columns. */
	readonly rows = $derived(this.computed?.rows ?? this.converted.rows);
	readonly convertedFrom = $derived(
		new Map([...this.converted.columns].map(([src, key]) => [key, src]))
	);

	// A computed column beside the first column its formula reads: a list's total beside the list.
	readonly allColumns = $derived(
		this.computed
			? placeComputed(
					this.#withConversions,
					this.computed.columns,
					this.computed.reads
				)
			: this.#withConversions
	);

	/** Holds the columns whose namespace prefix their heading keeps, as another column has the same name without it. */
	readonly #keepPrefix = $derived(prefixNeeded(this.allColumns));

	readonly mixedChips = $derived.by(() =>
		mixedChipColumns(
			this.#host.rows().slice(0, SAMPLE_ROWS),
			this.withAddedColumns,
			(c) => this.baseOptions.get(c),
			this.#host.settings.format
		)
	);

	readonly columnOptions = $derived.by(() => {
		const o: OptionsContext = {
			pivot: this.#host.pivot(),
			format: this.#host.settings.format,
			base: (c) => this.#ownOptions(c),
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
			new Set(this.addedColumns)
		);
		const kept = ordered.filter(
			(c) =>
				// A .NET `$id` only exists for `$ref`s to find; links name their target instead.
				!(c === '$id' && this.#host.settings.ids.size)
				&& !(c === '__typename' && this.#sameTypename)
		);
		return inReaderOrder(kept, this.userOrder);
	});

	/**
	 * Moves a column to sit at `to` among the columns available, as the side panel's list drags it;
	 * the order is the reader's from then on, kept with the table's layout.
	 */
	moveColumn(key: string, to: number) {
		const order = this.available.filter((c) => c !== key);
		order.splice(Math.max(0, Math.min(to, order.length)), 0, columnKey(key));
		this.userOrder = order;
	}

	/**
	 * Tells whether a column starts hidden before anyone picks: few rows fill it, or it holds OData's
	 * own fields (hiddenAtStart).
	 */
	startsHidden = (c: ColumnKey) => this.#atStart.has(c);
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

	/** Finds the kind of value a column holds, as shown by its icon: its first filled value's. */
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
			this.#ownOptions(k)?.label,
			this.#keepPrefix.has(k)
		);

	/** Finds a list or time addedColumn's own heading, unless an option names it or names are shown raw. */
	#derivedLabel(c: ColumnKey): string | undefined {
		if (
			this.columnOptions.get(c)?.label
			|| this.#host.settings.format.keys === 'names'
		)
			return undefined;
		const list = listPathOf(c);
		if (list) return listLabel(list, this.#fieldLabel);
	}

	/** Drops a column the menu added. */
	removeAddedColumn(column: ColumnKey) {
		this.readerAddedColumns = this.readerAddedColumns.filter(
			(p) => p !== column
		);
	}

	/** Lists the fields `column` can lend the table, ticked while shown as columns. */
	addableFields(column: ColumnKey) {
		const paths = addablePaths(this.#host.rows(), this.#host.columns(), column);
		const fields = paths.map((p) => {
			const present = this.addedColumns.includes(p) && !this.isHidden(p);
			const detail = present && this.isDetail(p);
			const shown = present && !detail;
			const list = listPathOf(p);
			let groups: string[];
			let label: string;
			if (list) {
				groups = [...list.list.slice(1), ...list.field.slice(0, -1)].map((k) =>
					this.#fieldLabel(k)
				);
				label = this.#fieldLabel(list.field.at(-1)!);
			} else {
				const parts = p.slice(column.length + 1).split('.');
				groups = parts.slice(0, -1).map((k) => this.#fieldLabel(k));
				label = this.#fieldLabel(parts.at(-1)!);
			}
			const show = () => {
				this.userHidden.set(p, false);
				if (!this.addedColumns.includes(p))
					this.readerAddedColumns = [...this.readerAddedColumns, p];
			};
			return {
				label,
				groups,
				shown,
				detail,
				calculated: !!list,
				toggle: () => {
					if (detail) {
						this.userDetails.set(p, false);
						return;
					}
					if (shown) {
						if (this.readerAddedColumns.includes(p)) this.removeAddedColumn(p);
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
		return [...fields, ...this.#formulaOffers(column)];
	}

	/**
	 * Lists what a formula can add from `column`, ticked while its column shows: a list's totals,
	 * spans and count, a date's time since the item before and until another date. Each is a formula
	 * the reader can open and change, named as its heading reads.
	 */
	#formulaOffers(column: ColumnKey) {
		const columns = this.#host.columns();
		if (!columns.includes(column)) return [];
		const offers = [
			...listOffers(this.#host.rows(), column),
			...(this.isDateColumn(column)
				? dateOffers(column, columns.filter(this.isDateColumn))
				: [])
		];
		return offers.map((o) => {
			const name = this.#offerName(o);
			const formula = offerFormula(o);
			const shown =
				this.compute?.[name] === formula && !this.isHidden(columnKey(name));
			return {
				label: this.#offerLabel(o),
				groups: [] as string[],
				shown,
				detail: false,
				calculated: true,
				toggle: () => {
					if (shown) this.removeFormula(name);
					else {
						this.userHidden.set(name, false);
						this.setFormula(name, formula);
					}
				},
				toggleDetail: () => {
					if (!shown) this.setFormula(name, formula);
					this.userDetails.set(name, !this.isDetail(columnKey(name)));
				}
			};
		});
	}

	/** Names an offered formula's column as its heading reads: `Line Items · Σ Total`, `Time since previous Placed`. */
	#offerName(o: FormulaOffer): string {
		const name = this.#fieldLabel;
		switch (o.of) {
			case 'sum':
				return `${name(o.list.at(-1)!)} · Σ ${o.field.map(name).join(' · ')}`;
			case 'span':
				return t('column.listSpan', {
					list: name(o.list.at(-1)!),
					field: o.field.map(name).join(' · ')
				});
			case 'count':
				return t('column.listCount', { list: name(o.list.at(-1)!) });
			case 'since':
				return t('column.sincePrevious', { column: name(o.column) });
			case 'between':
				return `${name(o.from)} → ${name(o.to)}`;
		}
	}

	/** Words an offered formula in the menu, under the column it comes from. */
	#offerLabel(o: FormulaOffer): string {
		switch (o.of) {
			case 'sum':
				return t('table.sumOf', { column: this.#fieldLabel(o.field.at(-1)!) });
			case 'span':
				return t('table.fieldSpan', {
					field: this.#fieldLabel(o.field.at(-1)!)
				});
			case 'count':
				return t('table.countOfItems');
			case 'since':
				return t('table.timeSincePrevious');
			case 'between':
				return t('table.timeUntil', { field: this.#fieldLabel(o.to) });
		}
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

	/** Formats each shown column's first filled value, for unclear and unclearFix. */
	readonly #firstFormatted = $derived(
		this.columns.map((c) => {
			const r = this.rows.find(
				(x) => x.cells[c] !== null && x.cells[c] !== undefined
			);
			return r ? this.formatted(c, r.cells[c], r.cells) : undefined;
		})
	);

	/**
	 * Explains, per shown column, why its values show only as written, when they may mean more (a duration
	 * without a unit): its heading says so once, rather than every cell. Judged on the first value.
	 */
	readonly unclear = $derived(this.#firstFormatted.map((f) => f?.unclear));
	/** Names, per shown column, the option that would settle its unclear values: what its menu offers. */
	readonly unclearFix = $derived(
		this.#firstFormatted.map((f) => f?.unclearFix)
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

	/** Finds a money column whose rows `of` don't share one currency (mixesCurrencies). */
	mixedMoney = (c: ColumnKey, of: Row[]): boolean =>
		mixesCurrencies(
			c,
			of,
			this.#host.settings.format,
			this.columnOptions.get(c)
		);
}
