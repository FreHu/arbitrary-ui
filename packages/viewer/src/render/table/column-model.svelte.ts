/* eslint-disable svelte/prefer-svelte-reactivity -- the Maps and Sets here are derived values, built whole and never changed in place */
import {
	cellLook,
	changeOptions,
	withLook
} from '@arbitrary-ui/core/infer/values/cell-looks';
import { keepWritten } from '@arbitrary-ui/core/infer/values/written-digits';
import { untrack } from 'svelte';
import {
	choiceBase,
	choiceUnless,
	sameWhileEqual,
	type ViewChoices,
	type ChoiceWhere
} from '../../document/view-choices.svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { firstSample } from '@arbitrary-ui/core/infer/sample.svelte';
import {
	columnType,
	type ColumnType
} from '@arbitrary-ui/core/infer/column-type';
import { leaving } from '@arbitrary-ui/core/infer/formula/result';
import { isIdColumn } from '@arbitrary-ui/core/infer/shown-table';
import {
	addConvertedColumns,
	signWithoutRate,
	detectRateField,
	withConversions,
	type Conversion
} from '@arbitrary-ui/core/infer/values/convert';
import type { NestedOptions } from '@arbitrary-ui/core/infer/search';
import {
	internalKey,
	isEmpty,
	isInternalKey,
	type Extent
} from '@arbitrary-ui/core/infer/guards';
import {
	EACH,
	valueOptions,
	type ColorScale,
	type FieldOptions,
	type Path,
	optionsAt
} from '@arbitrary-ui/core/infer/aui';
import { asLabel, type Label } from '@arbitrary-ui/core/infer/keys';
import { fieldLabels } from '../field-label';
import {
	addedColumnSource,
	addedKeys,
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
	numericRange,
	itemCount,
	scaledAmount,
	rangePosition,
	type Aggregate,
	type ColumnKind,
	amountReader,
	sampleOf,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	valueName,
	type DateFormat,
	formatDerived
} from '@arbitrary-ui/core/infer/values';
import { own, setOwn } from '@arbitrary-ui/core/infer/record';
import {
	checkColumns,
	computeColumns,
	linkProblems,
	placeComputed
} from '@arbitrary-ui/core/infer/formula/table';
import {
	oneOfSeveral,
	setHere,
	unknownColumns,
	type UnknownColumn
} from '@arbitrary-ui/core/infer/column-names';
import { formulaClock } from '@arbitrary-ui/core/infer/formula/compile';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { missingColumnsTitle, type RenderSettings } from '../context';
import { scaleFill, scaleLayer } from './scale';
import { clamp01 } from '../clamp';
import {
	addablePaths,
	computedColumnOptions,
	shownColumnOptions,
	orderFromOptions,
	mixedChipColumns,
	pinnedToEdges,
	hiddenAtStart,
	type OptionsContext,
	type PinSide
} from './table-columns';
import { signedChange, type Comparison } from './comparison';
import { readLimit } from '@arbitrary-ui/core/infer/asked-figures';
import { isUnread } from '@arbitrary-ui/core/infer/values/numerals';
import { fieldKind, type FieldKind } from '../field-kinds';
import { aggregateLabel, type Delta } from './table-view';
import { mixesCurrencies } from './table-figures';

/** Holds what a table hands its columns: its data and options, and where it sits in the document. */
export interface ColumnModelHost {
	/** Holds the rows as given, before addedColumns and conversions. */
	rows: () => Row[];
	/** Holds the data's own columns. */
	columns: () => ColumnKey[];
	/** Holds the table's options as shown: the reader's choices among them. */
	fieldOptions: () => FieldOptions | undefined;
	path: () => Path;
	/** Layers options over the resolved ones, e.g. a grouped view's already-converted sums. */
	overrides: () => Record<string, FieldOptions> | undefined;
	pivot: () => PivotKind | false;
	/** Gives header names to synthetic columns, e.g. a grouped view's counts. */
	labels: () => Record<string, string> | undefined;
	settings: RenderSettings;
	/** Gives the reader's choices: the document's shown now, or the table's own where it is shown outside one (a spec). */
	choices: () => ViewChoices;
	/**
	 * Names the table's scope where its options aren't the document's to write (a grouped table, a
	 * comparison): what the reader chooses in it is kept apart and never saved (see ViewChoices).
	 */
	scope?: string;
	/**
	 * Says the rows are made from the document's (a grouped table's groups): the options' filters are
	 * those rows', applied before they were made, so this table takes none of them.
	 */
	gathered?: boolean;
	/** Gives what a diff or pivot says of the rows, where the table shows one. */
	comparison?: () => Comparison | undefined;
}

/**
 * Holds a table's columns: the data's, fields added from inside others, money converted; which show, in what order,
 * pinned or as details; their options, labels, kinds and ranges. What the reader changes from the menu is a
 * choice in the document's ViewChoices, read back through the options. Works on all the rows, never on what a
 * search or filter leaves, so a column doesn't change as the reader narrows the rows.
 */
export class ColumnModel {
	#host: ColumnModelHost;
	/** Gives the reader's choices, read each time: the host may show another document's (see ColumnModelHost.choices). */
	get #choices(): ViewChoices {
		return this.#host.choices();
	}
	/**
	 * Holds the data's own columns hidden to start with (hiddenAtStart); added ones (conversions,
	 * addedColumns) aren't in the rows yet.
	 */
	readonly #atStart: Set<ColumnKey>;

	constructor(host: ColumnModelHost) {
		this.#host = host;
		this.#atStart = untrack(() =>
			hiddenAtStart(
				firstSample(host.rows()),
				host.columns(),
				!!host.settings.log
			)
		);
	}

	/** Gives where a column's path is: the same field in every row. */
	#columnAt = (c: ColumnKey): Path => [...this.#host.path(), EACH, c];

	/**
	 * Says where a choice on column `c`, or the table, goes: apart where the table's options aren't the
	 * document's, and for the key and value columns, which no option names.
	 */
	#where(c?: ColumnKey): ChoiceWhere {
		const scope =
			this.#host.scope
			?? (c === KEY_COLUMN || c === VALUE_COLUMN ? 'own' : undefined);
		return scope === undefined ? {} : { scope };
	}

	/** Sets an option of column `c` as the reader chose it: `null` turns it off, `undefined` forgets it. */
	setColumnOption<O extends keyof FieldOptions>(
		c: ColumnKey,
		option: O,
		value: FieldOptions[O] | null | undefined
	) {
		this.#choices.set(this.#columnAt(c), option, value, this.#where(c));
	}

	/** Sets an option of the table as the reader chose it (see setColumnOption). */
	setTableOption<O extends keyof FieldOptions>(
		option: O,
		value: FieldOptions[O] | null | undefined
	) {
		this.#choices.set(this.#host.path(), option, value, this.#where());
	}

	/** Undoes what a control set on column `c`: the file's own value again (see ViewChoices.putBack). */
	putBackColumnOption(c: ColumnKey, option: keyof FieldOptions) {
		this.#choices.putBack(
			this.#columnAt(c),
			option,
			choiceBase(this.#host.settings),
			this.#where(c)
		);
	}

	/** Reads the reader's choice of an option on column `c`: undefined untouched, `null` turned off. */
	#chosen<O extends keyof FieldOptions>(c: ColumnKey, option: O) {
		return this.#choices.chosen(this.#columnAt(c), option, this.#where(c));
	}

	/**
	 * Holds the `columns` and `compute` options, the same value while they say the same: a choice on the
	 * table (a sort) makes its options anew, and the columns shouldn't fill and work out every row again.
	 */
	readonly #columnsOption = $derived.by(
		sameWhileEqual(() => this.#host.fieldOptions()?.columns)
	);
	readonly #computeOption = $derived.by(
		sameWhileEqual(() => this.#host.fieldOptions()?.compute)
	);
	readonly #checkOption = $derived.by(
		sameWhileEqual(() => this.#host.fieldOptions()?.check)
	);

	/** Holds the table's options as the files write them, before the reader's choices. */
	readonly #fileOptions = $derived.by(() =>
		optionsAt(choiceBase(this.#host.settings), this.#host.path())
	);

	/** Reads an option of the table as the files write it; none where the table's options aren't theirs. */
	fileOption<O extends keyof FieldOptions>(
		option: O
	): FieldOptions[O] | undefined {
		return this.#where().scope === undefined
			? this.#fileOptions?.[option]
			: undefined;
	}

	/** Reads an option of column `c` as the files write it, before the reader's choices (see fileOption). */
	#fileColumnOption<O extends keyof FieldOptions>(
		c: ColumnKey,
		option: O
	): FieldOptions[O] | undefined {
		return this.#where(c).scope === undefined
			? optionsAt(choiceBase(this.#host.settings), this.#columnAt(c))?.[option]
			: undefined;
	}

	/** Resolves the per-column option for "any row" so index-specific rules don't hit whole columns. */
	resolveColumnOptions = (c: ColumnKey): FieldOptions | undefined => {
		const at = this.#columnAt(c);
		const written =
			c === KEY_COLUMN || c === VALUE_COLUMN
				? undefined
				: optionsAt(this.#host.settings, at);
		const fromOptions =
			this.#host.gathered && written?.filter !== undefined
				? { ...written, filter: undefined }
				: written;
		const { scope } = this.#where(c);
		const resolved =
			scope === undefined
				? fromOptions
				: this.#choices.scopedOver(scope, at, fromOptions);
		const extra = this.#host.overrides()?.[c];
		return extra ? { ...resolved, ...extra } : resolved;
	};

	readonly addedColumns = $derived.by(() =>
		addedColumnsFromOptions(
			{ columns: this.#columnsOption },
			this.#host.columns()
		)
	);

	/** Tells whether the reader added a column from the menu, rather than the options naming it. */
	addedByReader = (c: ColumnKey) =>
		this.addedColumns.includes(c) && !this.#fileOptions?.columns?.includes(c);

	/** Writes the `columns` option with `next` for its list: the reader's order and added columns. */
	#setColumns(next: readonly string[]) {
		const all = next.length === 1 && next[0] === REST;
		this.setTableOption(
			'columns',
			all && !this.#fileOptions?.columns ? undefined : next.map(columnKey)
		);
	}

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

	/**
	 * Holds each column's options, the same map while every column's say the same: a choice on the table
	 * (a sort) makes the options anew, and the columns' ranges shouldn't be worked out again for it.
	 */
	readonly baseOptions = $derived.by(
		sameWhileEqual(
			() =>
				new Map<string, FieldOptions | undefined>(
					this.withAddedColumns.map((c) => [c, this.resolveColumnOptions(c)])
				),
			(m) => stringify([...m])
		)
	);

	/** Gives rows as they leave the table for a copy: an amount a formula gave is whole, with its currency. */
	leaving = (of: Row[]): Row[] => {
		const amounts = [...(this.computed?.types ?? [])].filter(
			([, { options }]) => options.as !== undefined
		);
		return amounts.length
			? of.map((r) => {
					const cells = { ...r.cells };
					for (const [c, { options }] of amounts)
						if (cells[c] !== undefined)
							setOwn(cells, c, leaving(cells[c], r.cells, options));
					return { ...r, cells };
				})
			: of;
	};

	/** Tells whether a column holds dates, but for a few cells: it groups by period. */
	isDateColumn = (c: ColumnKey): boolean => this.#types(c)?.dated ?? false;

	conversionOf = (c: ColumnKey) => this.baseOptions.get(c)?.convert;

	/** Converts a column's amounts as the reader picked; `null` turns off the options' conversion. */
	setConversion = (c: ColumnKey, conversion: Conversion | null) =>
		this.setColumnOption(c, 'convert', conversion);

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
		addConvertedColumns(
			this.filled.rows,
			this.conversions,
			(c) => this.baseOptions.get(c) ?? this.resolveColumnOptions(columnKey(c))
		)
	);

	/** Holds, by converted column, the sign its source writes that doesn't say which currency it is: `$`. */
	readonly signsUnclear = $derived(
		new Map(
			[...this.conversions].flatMap(([source, c]) => {
				const sign = signWithoutRate(
					this.filled.rows,
					source,
					c,
					this.baseOptions.get(source)
				);
				const key = this.converted.columns.get(source);
				return sign && key ? [[key, sign] as const] : [];
			})
		)
	);

	readonly #withConversions = $derived(
		withConversions(this.withAddedColumns, this.converted.columns)
	);

	/**
	 * Holds the formula being written in the header's formula row, worked out as it's typed but not
	 * kept: a new column's, or a computed column's changed one (`from` its name). Unset while none is.
	 */
	formulaDraft = $state<FormulaDraft>();

	/** Holds the column whose name in the file is being typed in its heading; unset while none is. */
	naming = $state.raw<ColumnNaming>();

	/**
	 * Holds the table's formulas by column name: the `compute` option shown, with the draft over it.
	 * Undefined when there are none.
	 */
	readonly compute = $derived.by(() => {
		const saved = this.#computeOption;
		const draft = this.formulaDraft;
		if (!draft) return saved && Object.keys(saved).length ? saved : undefined;
		const next: Record<string, string> = { ...saved };
		if (draft.from !== undefined && draft.from !== draft.name)
			delete next[draft.from];
		setOwn(next, draft.name, draft.text);
		return next;
	});

	/** Sets a column's formula, renaming the column when `from` names its old name. */
	setFormula(name: string, formula: string, from?: string) {
		const next = { ...this.#computeOption };
		if (from !== undefined && from !== name) delete next[from];
		setOwn(next, name, formula);
		this.setTableOption('compute', next);
	}

	/** Removes a computed column's formula. */
	removeFormula(name: string) {
		const next = { ...this.#computeOption };
		delete next[name];
		this.setTableOption('compute', Object.keys(next).length ? next : null);
	}

	/** Names the column a formula gets to show beside or in place of the data's column `name`: one the table doesn't have. */
	#formulaName(name: string): string {
		const taken = new Set<string>([
			...this.#withConversions,
			...Object.keys(this.#computeOption ?? {})
		]);
		const base = t('formula.insteadName', { name });
		let free = base;
		for (let n = 2; taken.has(free); n++) free = `${base} ${n}`;
		return free;
	}

	/** Turns a formula named as a column the data has into a check on that column. */
	checkWithFormula(name: string) {
		const formula = this.#computeOption?.[name];
		if (formula === undefined) return;
		this.removeFormula(name);
		this.setTableOption('check', { ...this.#checkOption, [name]: formula });
	}

	/** Shows a formula named as a column the data has under a name of its own, and hides that column. */
	showFormulaInstead(name: string) {
		const formula = this.#computeOption?.[name];
		if (formula === undefined) return;
		this.setFormula(this.#formulaName(name), formula, name);
		this.setHidden(columnKey(name), true);
	}

	/** Adds a column holding what a check's formula gives, beside the column it checks. */
	showCheckAsColumn(name: string) {
		const formula = this.#checkOption?.[name];
		if (formula !== undefined)
			this.setFormula(this.#formulaName(name), formula);
	}

	/** Removes a column's check. */
	removeCheck(name: string) {
		const next = { ...this.#checkOption };
		delete next[name];
		this.setTableOption('check', Object.keys(next).length ? next : null);
	}

	/** Holds the columns the formulas work out, after the pulled-up and converted ones, which they can read. */
	readonly computed = $derived.by(() => {
		const compute = this.compute;
		if (!compute) return undefined;
		return computeColumns(
			this.converted.rows,
			this.#withConversions,
			compute,
			this.#formulaInput,
			this.#formulaRun
		);
	});

	/** Says how the table's formulas run: on the document's clock, and whether the table is the only one of its options. */
	get #formulaRun() {
		return {
			...formulaClock(this.#host.settings.format),
			only: !oneOfSeveral(this.#host.path())
		};
	}

	/** Gives the options a formula's input shows with: a column's, or a value's inside a nested cell. */
	#formulaInput = (column: string, ...below: string[]) =>
		below.length
			? this.nestedOptions(columnKey(column), below)
			: this.resolveColumnOptions(columnKey(column));

	/**
	 * Works the formulas out again over the first file's version of each changed row, in a
	 * comparison: a computed value that differs joins the comparison's `before`, so it shows as
	 * changed as any cell does. Lists what failed only there: the files may differ in shape, and a
	 * formula that fits the second may not fit the first. Undefined outside a comparison, without
	 * formulas, or without an item the first file has too.
	 */
	readonly computedBefore = $derived.by(() => {
		const comparison = this.#host.comparison?.();
		const computed = this.computed;
		const compute = this.compute;
		if (!comparison || !computed?.columns.length || !compute) return undefined;
		// The second file's row with every data cell the first file's: a column only the second has
		// is empty here, as it was there. Converted and pulled-up cells stay the second file's.
		const own = this.#host.columns();
		const before = this.converted.rows
			.filter((r) => comparison.firstItem(r.key))
			.map((r) => {
				const was = comparison.firstItem(r.key)!;
				const cells = { ...r.cells };
				for (const c of own)
					if (Object.hasOwn(was, c)) setOwn(cells, c, was[c]);
					else delete cells[c];
				keepWritten(r.cells, cells);
				keepWritten(was, cells);
				return { key: r.key, cells };
			});
		const run = computeColumns(
			before,
			this.#withConversions,
			compute,
			this.#formulaInput,
			formulaClock(this.#host.settings.format)
		);
		const after = new Map(computed.rows.map((r) => [r.key, r.cells]));
		const changed = new Map<RowKey, Record<string, unknown>>();
		for (const r of run.rows)
			for (const c of computed.columns) {
				const was = r.cells[c];
				if (stringify(was) === stringify(after.get(r.key)?.[c])) continue;
				changed.set(r.key, { ...changed.get(r.key), [c]: was });
			}
		return {
			comparison: comparison.withBefore(changed),
			// A mistake in a formula, or a field nothing has, is already said: only failures count.
			problems: run.problems.filter((p) => !p.error && !p.unknown)
		};
	});

	/**
	 * Lists the formulas that can't run, by name: each gets an empty column, so the formula row has a
	 * place to fix it. Not one named as a column the table has: that column is there already.
	 */
	readonly brokenFormulas = $derived(
		new Set(
			(this.computed?.problems ?? [])
				.filter((p) => p.error && p.error.code !== 'column_exists')
				.map((p) => p.name)
		)
	);

	/** Tells whether a column is worked out by a formula of the table's, one that runs or not. */
	isFormula = (c: ColumnKey) =>
		!!this.computed?.types.has(c) || this.brokenFormulas.has(c);

	/** Holds what the comparison says of the rows, computed columns' changes among them. */
	readonly comparison = $derived.by(
		() => this.computedBefore?.comparison ?? this.#host.comparison?.()
	);

	/**
	 * Holds each computed column's own options, its name as written and a duration's format among
	 * them, as baseOptions does for the rest. A formula that can't run keeps its name too.
	 */
	readonly #computedOptions = $derived(
		new Map(
			[
				...(this.computed?.types ?? []),
				...[...this.brokenFormulas].map((c) => [c, undefined] as const)
			].map(([c, type]) => [
				c,
				computedColumnOptions(c, type, this.resolveColumnOptions(columnKey(c)))
			])
		)
	);

	/** Gives a column's own options: the data's and pulled-up columns' from baseOptions, a computed one's from its kind. */
	#ownOptions(c: string): FieldOptions | undefined {
		return this.baseOptions.get(c) ?? this.#computedOptions.get(c);
	}

	/**
	 * Holds what the `check` option's formulas found over the rows, computed columns among them: the
	 * cells that hold something else than their formula gives, and the empty ones it fills. Undefined
	 * without the option.
	 */
	readonly checked = $derived.by(() => {
		const check = this.#checkOption;
		if (!check || !Object.keys(check).length) return undefined;
		const computed = this.computed;
		return checkColumns(
			computed?.rows ?? this.converted.rows,
			[...this.#withConversions, ...(computed?.columns ?? [])],
			check,
			(c) => this.resolveColumnOptions(columnKey(c)),
			{
				...this.#formulaRun,
				types: computed?.types
			}
		);
	});

	/** Lists what went wrong with the table's formulas: the `compute` option's, the `check` option's and the columns' `link`. */
	readonly formulaProblems = $derived([
		...(this.computed?.problems ?? []),
		...(this.checked?.problems ?? []),
		...linkProblems(
			[...this.#withConversions, ...(this.computed?.columns ?? [])],
			(c) => this.resolveColumnOptions(columnKey(c)),
			this.converted.rows
		)
	]);

	/**
	 * Lists the columns the document's own aui file names in this table's options that it doesn't have. None for
	 * rows laid side by side or gathered, whose options are another table's.
	 */
	readonly unknownColumns = $derived.by((): UnknownColumn[] => {
		const { ownKeys } = this.#host.settings;
		if (!ownKeys || this.#host.pivot() || this.#host.comparison?.()) return [];
		if (this.#where().scope !== undefined) return [];
		const set = setHere(ownKeys, this.#host.path());
		return set.size
			? unknownColumns(this.#host.fieldOptions(), {
					rows: this.#host.rows(),
					own: this.#host.columns(),
					columns: this.allColumns
				}).filter((u) => set.has(u.option.split('.')[0]))
			: [];
	});

	/** Holds every row, with its pulled-up fields, converted amounts and computed columns, and the empty cells a check fills. */
	readonly rows = $derived(
		this.checked?.rows ?? this.computed?.rows ?? this.converted.rows
	);
	/** Gives a cell's value as the data holds it, which is empty where a check fills the cell. */
	heldIn = (row: Row, c: ColumnKey): unknown =>
		this.checked?.checks.get(c)?.filled.has(row.key)
			? (this.computed?.rows ?? this.converted.rows).find(
					(r) => r.key === row.key
				)?.cells[c]
			: row.cells[c];
	readonly convertedFrom = $derived(
		new Map([...this.converted.columns].map(([src, key]) => [key, src]))
	);

	/** Remembers the column each computed column last sat after, for when its formula stops running. */
	#placedAfter: Record<string, string> = {};

	// A computed column beside the first column its formula reads: a list's total beside the list. One
	// that can't run reads nothing: where it last sat, a new one beside the column it was started
	// from, else last.
	readonly allColumns = $derived.by(() => {
		if (!this.computed) return this.#withConversions;
		const out = placeComputed(
			this.#withConversions,
			this.computed.columns,
			this.computed.reads
		);
		const draft = this.formulaDraft;
		const placed = this.#placedAfter;
		for (const name of this.brokenFormulas) {
			const c = columnKey(name);
			// Where it last ran, so a formula half typed stays put; a new one beside its start.
			const anchor =
				own(placed, name) ?? (draft?.name === name ? draft.after : undefined);
			const after = anchor === undefined ? -1 : out.indexOf(columnKey(anchor));
			if (after < 0) out.push(c);
			else out.splice(after + 1, 0, c);
		}
		const next: Record<string, string> = {};
		for (const c of this.computed.columns) {
			const at = out.indexOf(c);
			if (at > 0) setOwn(next, c, out[at - 1]);
		}
		for (const name of this.brokenFormulas)
			if (placed[name] !== undefined) setOwn(next, name, placed[name]);
		this.#placedAfter = next;
		return out;
	});

	/** Finds the headings of its columns by their options. */
	readonly #labels = $derived.by(() =>
		fieldLabels(this.#host.settings, this.allColumns)
	);

	readonly mixedChips = $derived.by(() =>
		mixedChipColumns(
			this.#host.rows(),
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
			labelOf: (c) => this.#fieldLabel(c),
			resolve: this.resolveColumnOptions,
			mixedChips: this.mixedChips,
			convertedFrom: this.convertedFrom,
			conversions: this.conversions
		};
		return shownColumnOptions(this.allColumns, this.#host.rows(), o);
	});

	/**
	 * Holds the options of the values inside nested cells, for the search: what each shows once its cell
	 * is opened. The same while those options say the same: a sort chosen makes every option anew, and
	 * the search shouldn't index every row again for it.
	 */
	readonly #nested = $derived.by(
		sameWhileEqual(
			() => {
				const { auiOptions, schemaOptions } = this.#host.settings;
				const options = {
					auiOptions: valueOptions(auiOptions),
					schemaOptions: schemaOptions && valueOptions(schemaOptions)
				};
				const at = [...this.#host.path(), EACH];
				const optionsOf: NestedOptions = (column, path) =>
					optionsAt(options, [...at, column, ...path]);
				return { options, at, optionsOf };
			},
			({ options, at }) => stringify([options, at])
		)
	);

	/** Gives the options of a value inside a nested cell (see #nested). */
	get nestedOptions(): NestedOptions {
		return this.#nested.optionsOf;
	}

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
	readonly available = $derived.by(() => this.#listedBy(this.#columnsOption));

	/** Lists the table's columns as a `columns` option of `columns` would. */
	#listedBy(columns: ColumnKey[] | undefined) {
		const ordered = orderFromOptions(
			this.allColumns,
			columns,
			this.converted.columns,
			new Set(this.addedColumns)
		);
		return ordered.filter(
			(c) =>
				!isIdColumn(c, this.#host.settings.ids)
				&& !(c === '__typename' && this.#sameTypename)
		);
	}

	/**
	 * Moves a column to sit at `to` among the columns available, as the side panel's list drags it: the
	 * `columns` option lists them all in the reader's order, then "...", so a column the data brings
	 * later still shows, last. An option without "..." stays without it: it leaves the other columns out.
	 * Back in the order the file gives, the file's own option stands.
	 */
	moveColumn(key: string, to: number) {
		const order = this.available.filter((c) => c !== key);
		order.splice(Math.max(0, Math.min(to, order.length)), 0, columnKey(key));
		const file = this.fileOption('columns');
		if (
			this.addedColumns.every((c) => file?.includes(c))
			&& stringify(order) === stringify(this.#listedBy(file))
		)
			return this.setTableOption('columns', undefined);
		const next = this.#keepUnseen(order.filter((c) => !isInternalKey(c)));
		this.#setColumns(
			this.#columnsListed.includes(REST) ? [...next, REST] : next
		);
	}

	/**
	 * Puts the columns the `columns` option names and this table doesn't show (another file's, IDs left
	 * out by a setting) back into `order`, each after the one it follows in the option.
	 */
	#keepUnseen(order: readonly ColumnKey[]): ColumnKey[] {
		const out = [...order];
		let after = -1;
		for (const c of this.#columnsListed) {
			if (c === REST) continue;
			const at = out.indexOf(c);
			if (at < 0) out.splice(++after, 0, c);
			else after = at;
		}
		return out;
	}

	/**
	 * Tells whether a column starts hidden before anyone picks: few rows fill it, or it holds OData's
	 * own fields (hiddenAtStart).
	 */
	startsHidden = (c: ColumnKey) => this.#atStart.has(c);
	/** Tells whether a column is hidden: by the options, else as it starts. Listed in the menu either way. */
	isHidden = (c: ColumnKey) =>
		this.columnOptions.get(c)?.hidden ?? this.startsHidden(c);

	/** Tells whether the app hides a column by itself, no option asking for it: the reader may not know of it. */
	hiddenByApp = (c: ColumnKey) =>
		this.columnOptions.get(c)?.hidden === undefined && this.startsHidden(c);

	/** Hides or shows a column: an option only where that differs from how the column starts. */
	setHidden = (c: ColumnKey, hidden: boolean) =>
		this.setColumnOption(
			c,
			'hidden',
			choiceUnless(
				hidden === this.startsHidden(c),
				hidden,
				this.#fileColumnOption(c, 'hidden')
			)
		);

	/** Tells whether a column is shown in full on a line under each row instead of in a column of its own. */
	isDetail = (c: ColumnKey): boolean =>
		// A name is typed in a heading, which only a column has.
		!(this.naming?.cards || this.naming?.column === c)
		&& !!(
			this.columnOptions.get(c)?.detail
			?? this.#host.fieldOptions()?.cards
			?? false
		);

	/** Tells whether a column's line under each row starts closed, under its heading (`"detail": "closed"`). */
	isClosedDetail = (c: ColumnKey) =>
		this.columnOptions.get(c)?.detail === 'closed';

	/** Tells whether the files' own `cards` and `detail` options put just the columns `now` says under each row. */
	#filesDetails(now: ReadonlyMap<ColumnKey, boolean>) {
		const cards = this.fileOption('cards');
		const own = new Map(
			[...now.keys()].map((c) => [c, this.#fileColumnOption(c, 'detail')])
		);
		return (
			(cards !== undefined || [...own.values()].some((d) => d !== undefined))
			&& [...now].every(
				([c, d]) =>
					d === !!(own.get(c) ?? cards)
					// Closed by the reader is a choice of its own, which the files don't make.
					&& !(d && this.isClosedDetail(c) && own.get(c) !== 'closed')
			)
		);
	}

	/**
	 * Shows the columns `detail` names under each row, or back in their columns. Every shown column a detail
	 * is the table's `cards`; otherwise each column says, and cards the options set are turned off. Back
	 * to what the files' own options say, those stand. A closed one stays closed.
	 */
	setDetails(detail: ReadonlyMap<ColumnKey, boolean>) {
		const closed = new Set(this.available.filter(this.isClosedDetail));
		const now = new Map(
			this.available.map((c) => [c, detail.get(c) ?? this.isDetail(c)])
		);
		if (this.#filesDetails(now)) {
			this.setTableOption('cards', undefined);
			for (const c of now.keys()) this.setColumnOption(c, 'detail', undefined);
			return;
		}
		const shown = this.available.filter((c) => !this.isHidden(c));
		if (shown.length && shown.every((c) => now.get(c))) {
			this.setTableOption('cards', true);
			for (const c of shown) {
				if (closed.has(c)) continue;
				this.setColumnOption(c, 'detail', undefined);
				// Among cards, a column kept out of them by its option joins them.
				if (this.resolveColumnOptions(c)?.detail === false)
					this.setColumnOption(c, 'detail', null);
			}
			return;
		}
		const cardsBefore = !!this.#host.fieldOptions()?.cards;
		if (cardsBefore) this.setTableOption('cards', null);
		const touched = cardsBefore ? this.available : [...detail.keys()];
		for (const c of touched) {
			const below = now.get(c)!;
			if (below && closed.has(c)) continue;
			const own = this.#fileColumnOption(c, 'detail');
			// A file's "closed" stays closed, rather than a plain `true`.
			this.setColumnOption(
				c,
				'detail',
				choiceUnless(!below, below, own === undefined ? own : !!own)
			);
		}
	}

	/** Shows one column under each row, or back in its column. */
	setDetail = (c: ColumnKey, detail: boolean) =>
		this.setDetails(new Map([[c, detail]]));

	/** Shows one column under each row, its line starting open, or closed under its heading. */
	setDetailLine(c: ColumnKey, line: 'open' | 'closed') {
		if (!this.isDetail(c)) this.setDetail(c, true);
		const own = this.#fileColumnOption(c, 'detail');
		const detail = line === 'closed' ? line : true;
		const said = own ?? !!this.#host.fieldOptions()?.cards;
		this.setColumnOption(c, 'detail', detail === said ? undefined : detail);
	}

	pinSide = (c: ColumnKey): PinSide | undefined => {
		if (this.isDetail(c)) return undefined;
		// The formula being written sticks at the end, in view while it's typed; back in its place once kept.
		if (this.formulaDraft?.name === c) return 'end';
		// Unpinned by the reader: the pivot's key column too.
		if (this.#chosen(c, 'pinned') === null) return undefined;
		const p =
			this.columnOptions.get(c)?.pinned
			?? (this.#host.pivot() && c === KEY_COLUMN ? 'start' : undefined);
		return p || undefined;
	};

	/** Pins a column at a side, or with `false` back in its place. */
	setPin = (c: ColumnKey, side: PinSide | false) =>
		this.setColumnOption(c, 'pinned', side === false ? null : side);

	/**
	 * Lists every column, detail ones last: search, sorting and filters see them all, while the header
	 * and the cells stop before the details (see `details`), so indexes into this stay aligned. The same
	 * list while it holds the same columns, so a choice on the table (a sort) doesn't work their ranges out again.
	 */
	readonly columns = $derived.by(
		sameWhileEqual((): ColumnKey[] => {
			const shown = this.available.filter((c) => !this.isHidden(c));
			const after = this.naming?.after;
			if (after !== undefined)
				shown.splice(this.#placeAfter(after, shown), 0, NEW_COLUMN);
			const ordered = pinnedToEdges(shown, this.pinSide);
			return [
				...ordered.filter((c) => !this.isDetail(c)),
				...ordered.filter(this.isDetail)
			];
		})
	);

	/**
	 * Lists the columns a copy of whole items takes: every one shown, and those the app hides by itself, each after
	 * the one it follows in the file.
	 */
	readonly itemColumns = $derived.by((): ColumnKey[] => {
		if (!this.available.some(this.hiddenByApp)) return this.columns;
		const out = [...this.columns];
		let after = -1;
		for (const c of this.available)
			if (this.hiddenByApp(c)) out.splice(++after, 0, c);
			else if (out.includes(c)) after = out.indexOf(c);
		return out;
	});

	readonly details = $derived(this.columns.filter(this.isDetail));
	/** Tells whether every shown column sits below its row, so each row reads as a card of fields. */
	readonly cards = $derived(
		this.columns.length > 0 && this.details.length === this.columns.length
	);

	/** Holds, per detail column, the kind its icon shows, the same in every row. */
	readonly detailKinds = $derived.by(
		() => new Map(this.details.map((c) => [c, this.fieldKindOf(c)]))
	);

	/** Finds the kind of value a column holds, as shown by its icon: what most of its cells are. */
	fieldKindOf(c: ColumnKey): FieldKind | undefined {
		const r = this.#types(c)?.typical;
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
	#beforeCards:
		| {
				cards: boolean | null | undefined;
				details: Map<ColumnKey, boolean | 'closed' | null | undefined>;
		  }
		| undefined;

	/** Turns cards on (every shown column a detail) or off (the reader's choices from before, else every one a column). */
	setCards = (on: boolean) => {
		if (on) {
			this.#beforeCards = {
				cards: this.#choices.chosen(this.#host.path(), 'cards', this.#where()),
				details: new Map(
					this.available.map((c) => [c, this.#chosen(c, 'detail')])
				)
			};
			this.setDetails(new Map(this.columns.map((c) => [c, true])));
			return;
		}
		const before = this.#beforeCards;
		this.#beforeCards = undefined;
		if (before) {
			this.setTableOption('cards', before.cards);
			for (const [c, detail] of before.details)
				this.setColumnOption(c, 'detail', detail);
		}
		// Options that make every column a detail would leave the cards on.
		if (this.cards)
			this.setDetails(new Map(this.columns.map((c) => [c, false])));
	};

	/**
	 * Finds the place right after `after` among `columns`, past what is worked out from it: a converted
	 * amount, a field from inside it, a formula's column.
	 */
	#placeAfter(after: ColumnKey, columns: readonly ColumnKey[]): number {
		const own = this.#host.columns();
		let i = columns.indexOf(after);
		if (i < 0) return columns.length;
		do i++;
		while (i < columns.length && !own.includes(columns[i]));
		return i;
	}

	/**
	 * Keeps a column just written to the file where it showed while it was named, after `after`: an option
	 * says so only where the table would hide it or put it elsewhere.
	 */
	keepAfter(c: ColumnKey, after: ColumnKey) {
		if (this.isHidden(c)) this.setHidden(c, false);
		const others = this.available.filter((o) => o !== c);
		const to = this.#placeAfter(after, others);
		if (this.available.indexOf(c) !== to) this.moveColumn(c, to);
	}

	/** Cycles a column: hidden → shown as a detail; a detail → a column; a column → a detail. */
	toggleDetail = (c: ColumnKey) => {
		if (this.isHidden(c)) {
			this.setHidden(c, false);
			this.setDetail(c, true);
		} else this.setDetail(c, !this.isDetail(c));
	};

	readonly pinnedStartCount = $derived(
		this.columns.filter((c) => this.pinSide(c) === 'start').length
	);

	readonly pinnedEndCount = $derived(
		this.columns.filter((c) => this.pinSide(c) === 'end').length
	);

	readonly hiddenCount = $derived(this.available.filter(this.isHidden).length);
	/** Lists the hidden columns' headings, in the menu's order. */
	readonly hiddenLabels = $derived(
		this.available.filter(this.isHidden).map((c) => this.labelOf(c))
	);

	/**
	 * Lists the headings of the data's own columns the table doesn't show: hidden ones, and those the `columns` option
	 * leaves out, which the menu doesn't list either. Whoever sends the data sends them all the same. Of one that
	 * shows in part, as a column added from inside it, the fields that don't; none that is empty in every row.
	 */
	readonly unseenLabels = $derived.by(() => {
		const shown = new Set(this.available.filter((c) => !this.isHidden(c)));
		const own = this.#host.columns();
		const inPart = new Set(
			this.addedColumns.flatMap((p) =>
				shown.has(p) ? (addedColumnSource(p, own) ?? []) : []
			)
		);
		const rows = this.#host.rows();
		return own
			.filter(
				(c) =>
					!shown.has(c)
					&& !isInternalKey(c)
					&& !isIdColumn(c, this.#host.settings.ids)
					&& !(c === '__typename' && this.#sameTypename)
					&& rows.some(({ cells }) => !isEmpty(cells[c]))
			)
			.flatMap((c) =>
				inPart.has(c)
					? this.addableFields(c).flatMap((f) =>
							f.shown || f.detail
								? []
								: [[this.labelOf(c), ...f.groups, f.label].join(' › ')]
						)
					: [this.labelOf(c)]
			);
	});

	aggLabel = (fn: Aggregate, c: ColumnKey) =>
		aggregateLabel(fn, this.offersOf(c)[0] === 'date');

	scaleOf = (c: ColumnKey): ColorScale | undefined =>
		this.columnOptions.get(c)?.scale;

	/** Colors a column's cells by a scale the reader picked; `null` turns off the options'. */
	setScale = (c: ColumnKey, scale: ColorScale | null) =>
		this.setColumnOption(c, 'scale', scale);

	/** Shows a column's dates in the style picked; automatic is no option at all. */
	setDateFormat = (c: ColumnKey, style: DateFormat) =>
		this.setColumnOption(
			c,
			'dateFormat',
			choiceUnless(
				style === 'auto',
				style,
				this.#fileColumnOption(c, 'dateFormat')
			)
		);

	/** Reads the number a cell's color goes by: its amount as it shows, or how many objects its list holds. */
	scaled = (c: ColumnKey, v: unknown): number | undefined =>
		(this.readsOf(c).amounts?.read ?? scaledAmount)(v);

	/** Gives a cell's color by value (see scale.ts), for the cells of a column with a scale. */
	cellScale = (
		c: ColumnKey,
		v: unknown,
		at: number | undefined,
		range: Extent | undefined
	): string | undefined => {
		const scale = this.scaleOf(c);
		if (!scale || at === undefined || !range) return undefined;
		const n = this.scaled(c, v);
		if (n === undefined) return undefined;
		return scaleLayer(scaleFill(scale, n, at, range));
	};

	/** Totals a column as the reader picked; `null` turns off the options' total. */
	setAggregate = (c: ColumnKey, fn: Aggregate | null) =>
		this.setColumnOption(c, 'aggregate', fn);

	aggregateOf = (c: ColumnKey): Aggregate | null | undefined => {
		// The reader's pick holds even where the rules below would give none or another.
		const chosen = this.#chosen(c, 'aggregate');
		if (chosen !== undefined) return chosen;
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
		if (c === VALUE_COLUMN) return t('common.value');
		if (c === NOTE_COLUMN) return t('notes.note');
		if (c === NEW_COLUMN) return t('formula.newColumn');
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
			? this.#labels(this.#columnAt(c), this.columnOptions.get(c) ?? {})
			: asLabel(given);
	};

	/** Finds a field's heading as its own column would show it, the aui file's labels included. */
	#fieldLabel = (k: string) =>
		this.#givenLabel(k) ?? this.#labels([k], this.#ownOptions(k) ?? {});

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

	/** Lists what the `columns` option shown says, "..." standing for every column it doesn't name. */
	readonly #columnsListed = $derived.by(() => this.#columnsOption ?? [REST]);

	/** Adds a field from inside another as a column: after what the options list, beside its source. */
	#addColumn(column: ColumnKey) {
		if (!this.addedColumns.includes(column))
			this.#setColumns([...this.#columnsListed, column]);
	}

	/** Drops a column added from inside another. */
	removeAddedColumn(column: ColumnKey) {
		this.#setColumns(this.#columnsListed.filter((p) => p !== column));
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
				const parts = addedKeys(this.#host.rows(), column, p);
				groups = parts.slice(0, -1).map((k) => this.#fieldLabel(k));
				label = this.#fieldLabel(parts.at(-1)!);
			}
			const show = () => {
				this.setHidden(p, false);
				this.#addColumn(p);
			};
			return {
				label,
				groups,
				shown,
				detail,
				calculated: !!list,
				toggle: () => {
					if (detail) {
						this.setDetail(p, false);
						return;
					}
					if (shown) {
						if (this.addedByReader(p)) this.removeAddedColumn(p);
						else this.setHidden(p, true);
						return;
					}
					this.setDetail(p, false);
					show();
				},
				toggleDetail: () => {
					if (!present) {
						show();
						this.setDetail(p, true);
						return;
					}
					this.setDetail(p, !detail);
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
						this.setHidden(columnKey(name), false);
						this.setFormula(name, formula);
					}
				},
				toggleDetail: () => {
					if (!shown) this.setFormula(name, formula);
					this.setDetail(columnKey(name), !this.isDetail(columnKey(name)));
				}
			};
		});
	}

	/** Names an offered formula's column as its heading reads: `Line Items · ∑ Total`, `Time since previous Placed`. */
	#offerName(o: FormulaOffer): string {
		const name = this.#fieldLabel;
		switch (o.of) {
			case 'sum':
				return `${name(o.list.at(-1)!)} · ${t('table.sumOf', {
					column: o.field.map(name).join(' · ')
				})}`;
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

	/** Gives the type of a column (columnType): worked out once asked, as it reads every row. */
	readonly #types = $derived.by(() => {
		// Each read once: outside a render, a derived value is worked out again on every read.
		const optionsOf = this.columnOptions;
		const rows = this.rows;
		const available = new Set(this.available);
		// A cache, not state: what it holds follows from the values read above.
		const known = new Map<ColumnKey, ColumnType>();
		return (c: ColumnKey) => {
			let found = known.get(c);
			if (!found && available.has(c)) {
				known.set(c, (found = columnType(rows, c, optionsOf.get(c))));
			}
			return found;
		};
	});

	/** Gives the type of a column, for its settings panel; undefined for one the table doesn't have. */
	typeOf = (c: ColumnKey): ColumnType | undefined => this.#types(c);

	kindOf = (c: ColumnKey): ColumnKind => this.#types(c)?.kind ?? 'other';

	/** Lists what totals, a range filter and charts can count in a column, the kind of most cells first. */
	offersOf = (c: ColumnKey): readonly ColumnKind[] =>
		this.#types(c)?.offers ?? [];

	/**
	 * Gives the options a filter's limits are typed and shown by: what one of the column's numbers stands for, stated
	 * or by its name, so 20 finds €20.00 in a column of cents. Amounts in several scales (yen beside dollars) have none.
	 */
	limitsBy = (c: ColumnKey): FieldOptions | undefined => {
		const times = this.#types(c)?.scale?.times;
		return typeof times === 'number' ? { multiplier: times } : undefined;
	};

	/** Reads a limit typed for a column (readLimit), in the numbers of the file. */
	readLimit = (c: ColumnKey, typed: string) =>
		readLimit(
			typed,
			this.rows,
			c,
			{
				reads: this.readsOf(c),
				options: this.columnOptions.get(c),
				scale: this.limitsBy(c)
			},
			this.#host.settings.format
		);

	/** Gives what reads a column's cells as they show, for the figures over it. */
	readsOf = (c: ColumnKey): ColumnReads => {
		const source = this.convertedFrom.get(c);
		return {
			...this.#types(c)?.reads,
			...(source !== undefined && { source })
		};
	};

	/** Tells whether a column holds amounts. */
	isNumeric = (c: ColumnKey): boolean => this.#types(c)?.numeric ?? false;
	/** Decides, per shown column, whether it holds amounts: right-aligned, colored, charted. */
	readonly numeric = $derived(this.columns.map(this.isNumeric));

	/** Formats a value of each shown column that is as most are, or its first that isn't read, for unclear and unclearFix. */
	readonly #firstFormatted = $derived(
		this.columns.map((c) => {
			const options = this.columnOptions.get(c);
			const r = options?.unread
				? this.rows.find(({ cells: { [c]: v } }) => {
						return typeof v === 'string' && isUnread(v, options);
					})
				: this.#types(c)?.typical;
			return r ? this.formatted(c, r.cells[c], r.cells) : undefined;
		})
	);

	/**
	 * Explains, per shown column, why its values show only as written, when they may mean more (a duration
	 * without a unit): its heading says so once, rather than every cell. Judged on a value as most are.
	 */
	readonly unclear = $derived(
		this.#firstFormatted.map((f, i) => {
			const sign = this.signsUnclear.get(this.columns[i]);
			return sign ? t('value.currencyUnclear', { sign }) : f?.unclear;
		})
	);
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
			if (this.numeric[i])
				return numericRange(this.rows, c, amountReader(this.readsOf(c)));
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
		const p = rangePosition(
			v,
			this.colorRanges[i],
			this.readsOf(this.columns[i]).amounts?.read ?? scaledAmount
		);
		return p === undefined ? undefined : clamp01(p);
	};

	/** Formats how much a number moved, signed, as `c` formats values; none when it didn't, or stands for a name. */
	signed = (
		c: ColumnKey | 'count',
		old: unknown,
		now: unknown,
		cells?: Record<string, unknown>,
		of = this.rows
	): Delta | undefined => {
		const { format } = this.#host.settings;
		if (c === 'count')
			return signedChange(
				old,
				now,
				(size) => formatValue(c, size, cells, format).text
			);
		const options = this.columnOptions.get(c);
		// From `warn` (40) to `error` (50) isn't 10 more of anything.
		if ([old, now].some((v) => valueName(v, options) !== undefined))
			return undefined;
		// A cell with a look of its own moves in it: from 10% to 40% by 30%, among amounts.
		const own = cellLook(cells, c, options);
		if (own?.format) {
			const by = changeOptions(withLook(options, own));
			return signedChange(old, now, (size) => {
				const { text } = formatValue(c, size, undefined, format, by);
				// In thousands a change by one is no change to see.
				return /[1-9]/.test(text)
					? text
					: formatValue(undefined, size, undefined, format).text;
			});
		}
		return signedChange(
			old,
			now,
			(size) =>
				formatDerived(
					c,
					size,
					sampleOf(of, c, this.readsOf(c)),
					cells,
					format,
					options
				).text
		);
	};

	/** Finds a money column whose rows `of` don't share one currency (mixesCurrencies). */
	mixedMoney = (c: ColumnKey, of: Row[]): boolean =>
		mixesCurrencies(
			c,
			of,
			this.#host.settings.format,
			this.columnOptions.get(c)
		);
}

/** Stands for a column the file doesn't have yet, shown empty while its name is typed. */
export const NEW_COLUMN = columnKey(internalKey('new'));

/** Describes a column whose name in the file is being typed in its heading. */
export interface ColumnNaming {
	column: ColumnKey;
	/** Names the column a new one (NEW_COLUMN) shows after. */
	after?: ColumnKey;
	/** Says the items show as cards otherwise, which have no headings. */
	cards: boolean;
}

/** Describes a formula being written in the formula row, before it's kept. */
export interface FormulaDraft {
	/** Names the column, as the heading says. */
	name: string;
	text: string;
	/** Names the computed column it changes; unset for a new one. */
	from?: string;
	/** Names the column a new one was started from, which it sits beside while it can't run. */
	after?: ColumnKey;
}
