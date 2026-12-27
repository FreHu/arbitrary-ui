// Writes formulas in the header's formula row: a new column's, started from a menu, or a computed
// column's, changed in place. What's typed is worked out into its column as a draft (ColumnModel's
// formulaDraft) and kept on Enter or on leaving the field; Esc puts back what was there. Save view
// writes the kept formulas into the aui file.
import type { FormulaStart } from './formula-starts';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { columnKey, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
import {
	readSample,
	valueCounts
} from '@arbitrary-ui/core/infer/formula/table';
import {
	tableShape,
	type RecordShape
} from '@arbitrary-ui/core/infer/formula/shapes';
import type { ColumnModel } from './column-model.svelte';

/** Says which formula field takes the keys next, and where its cursor goes. */
export interface FormulaFocus {
	name: string;
	/** Places the cursor in the formula; its end when unset. */
	caret?: number;
}

export class FormulaEditing {
	readonly #cm: ColumnModel;

	/** Holds the field to focus once it renders; the field clears it as it takes the focus. */
	focusing = $state<FormulaFocus>();
	/** Names the new column whose name the formula row asks for before its formula; its field clears it as it takes the focus. */
	naming = $state<string>();
	/** Tells whether the formula row shows: opened by a formula's mark, its menu, a chip or a new column, until closed. */
	open = $state(false);
	/** Names the computed column whose formula the formula row shows; the first one when unset or gone. */
	active = $state<string>();

	constructor(cm: ColumnModel) {
		this.#cm = cm;
	}

	/** Lists the computed columns the header shows, in their order. */
	readonly names = $derived.by(() => {
		const cm = this.#cm;
		return cm.columns.filter((c) => !cm.isDetail(c) && cm.isFormula(c));
	});

	/**
	 * Tells whether the formula row shows: open, with a computed column the header shows. A column
	 * dropped or hidden while it's open takes the row with it.
	 */
	get showing(): boolean {
		return this.open && this.names.length > 0;
	}

	/** Picks the column the formula row shows among the computed columns `names` the header has. */
	shownOf<K extends string>(names: readonly K[]): K | undefined {
		return names.find((n) => n === this.active) ?? names[0];
	}

	/** Tells whether `name` has a formula being written, not kept yet. */
	drafting(name: string): boolean {
		return this.#cm.formulaDraft?.name === name;
	}

	/** Tells whether the draft is a new column's, not kept yet. */
	isNew(name: string): boolean {
		const d = this.#cm.formulaDraft;
		return d?.name === name && d.from === undefined;
	}

	/** Picks `base` when no column has it, else `base 2`, `base 3`…; with no base, "New column 1", "New column 2"… */
	#freeName(base?: string): string {
		const taken: readonly string[] = this.#cm.allColumns;
		if (base && !taken.includes(base)) return base;
		for (let n = base ? 2 : 1; ; n++) {
			const candidate = base
				? `${base} ${n}`
				: t('formula.defaultName', { n: String(n) });
			if (!taken.includes(candidate)) return candidate;
		}
	}

	/**
	 * Adds a new column, from a start or empty, beside `after` while its formula can't run. A start
	 * names it, and the cursor goes into its formula; without a name, the formula row asks for one first.
	 */
	add(start?: FormulaStart, after?: ColumnKey) {
		this.#revealAll();
		const name = this.#freeName(start?.name || undefined);
		this.#cm.formulaDraft = { name, text: start?.text ?? '', after };
		this.active = name;
		this.open = true;
		if (start?.name) this.focusing = { name, caret: start.caret };
		else this.naming = name;
	}

	/** Puts the keys into a computed column's formula, showing the column first where it's hidden. */
	focus(name: string) {
		const cm = this.#cm;
		const c = columnKey(name);
		if (cm.cards) cm.setCards(false);
		else if (cm.isDetail(c)) cm.setDetail(c, false);
		if (cm.isHidden(c)) cm.setHidden(c, false);
		this.active = name;
		this.open = true;
		this.focusing = { name };
	}

	/**
	 * Opens the formula row on the column it showed last, else the first computed column, else a new
	 * column; closes it while open. `from` is in the table, whose mark gets the keys on closing.
	 */
	toggle(from?: Element) {
		if (this.showing) {
			this.close(from);
			return;
		}
		const name = this.shownOf(this.names);
		if (name === undefined) this.add();
		else this.focus(name);
	}

	/** Leaves cards for rows, where the header and its formula row show. */
	#revealAll() {
		if (this.#cm.cards) this.#cm.setCards(false);
	}

	/** Works out what's typed into the column, without keeping it. */
	type(name: string, text: string) {
		const cm = this.#cm;
		const draft = cm.formulaDraft;
		if (draft?.name === name) {
			if (draft.text !== text) cm.formulaDraft = { ...draft, text };
			return;
		}
		if (cm.compute?.[name] === text) return;
		cm.formulaDraft = { name, text, from: name };
	}

	/**
	 * Keeps the formula: a new column's once it has one, a computed column's changed one. An empty
	 * one removes nothing: a new column goes, a computed one keeps its formula.
	 */
	keep(name: string, text: string) {
		const cm = this.#cm;
		const draft = cm.formulaDraft;
		const formula = text.trim();
		cm.formulaDraft = undefined;
		if (!formula) return;
		if (draft?.name === name && draft.from === undefined)
			cm.setFormula(name, formula);
		else if (cm.compute?.[name] !== formula) cm.setFormula(name, formula, name);
	}

	/**
	 * Closes the formula row, putting back what wasn't kept. The keys go to the mark of `name`, the
	 * column it showed, found in the table `from` is in.
	 */
	close(from?: Element, name = this.active) {
		const table =
			from?.closest('table')
			?? from?.closest('.au-table-block')?.querySelector('table');
		this.revert();
		this.open = false;
		if (!table || name === undefined) return;
		requestAnimationFrame(() =>
			table
				.querySelector<HTMLElement>(
					`th[data-key="${CSS.escape(name)}"] .au-formula-open`
				)
				?.focus()
		);
	}

	/** Puts back what was there: a new column goes, a computed one shows its kept formula again. */
	revert() {
		this.#cm.formulaDraft = undefined;
	}

	/**
	 * Renames a computed column, or a new one being written: the `compute` option's key, not a label
	 * over it. Says what's wrong instead where another column has the name.
	 */
	rename(from: string, to: string): string | undefined {
		const cm = this.#cm;
		const name = to.trim();
		if (!name || name === from) return undefined;
		if (cm.allColumns.some((c) => c === name))
			return t('formula.columnExists', { name });
		const draft = cm.formulaDraft;
		if (this.active === from) this.active = name;
		if (draft?.name === from) {
			cm.formulaDraft = { ...draft, name };
			return undefined;
		}
		const formula = cm.compute?.[from];
		if (formula !== undefined) cm.setFormula(name, formula, from);
		return undefined;
	}

	/** Lists the columns a formula can read: every column but its own, and the computed ones after it. */
	columns(name: string): string[] {
		return this.#cm.allColumns.filter((c) => c !== name);
	}

	/** Describes the table's items for a formula's suggestions and checks: every column but its own. */
	row(name: string): RecordShape {
		const columns = this.columns(name);
		return tableShape(
			readSample(this.#cm.rows, columns, (c) =>
				this.#cm.columnOptions.get(columnKey(c))
			),
			columns
		);
	}

	/** Counts a column's values, for the note on a text that differs from them only in case. */
	valuesOf = (field: string): ReadonlyMap<unknown, number> | undefined =>
		this.#cm.allColumns.includes(columnKey(field))
			? valueCounts(this.#cm.rows, field)
			: undefined;
}
