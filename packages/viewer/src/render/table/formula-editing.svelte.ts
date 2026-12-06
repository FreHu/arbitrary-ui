// Holds the formula being written in a table's formula box, and works out its preview as it's typed:
// what a column's formula gives for the first items. Saving sets the reader's formula over the
// options'; Save view writes it into the aui file.
import type { FormulaStart } from './formula-starts';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { compileFormula } from '@arbitrary-ui/core/infer/formula/compile';
import { computeColumn } from '@arbitrary-ui/core/infer/formula/run';
import { valueCounts } from '@arbitrary-ui/core/infer/formula/table';
import {
	tableShape,
	type RecordShape
} from '@arbitrary-ui/core/infer/formula/shapes';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import type { ColumnModel } from './column-model.svelte';
import type { RenderSettings } from '../context';
import { faultText } from '../formula/formula-words';

/** Says which formula the box is open on: a new column's, or `name`'s to change it. */
export interface FormulaBox {
	x: number;
	y: number;
	/** Names the computed column being changed; unset for a new one. */
	name?: string;
	/** Holds a formula to start a new column from (formula-starts.ts), the box's text as it opens. */
	start?: FormulaStart;
}

/** Describes what the formula would do: what's wrong, or what it gives, worded for the box. */
export interface FormulaPreview {
	/** Says what's wrong that keeps the box from saving; the formula box itself says what's wrong in the text. */
	error?: string;
	/** Says what it gives. */
	text?: string;
}

/** Holds how many items the preview works the formula out for, and how many values it shows. */
const TRIED = 50;
const SHOWN = 3;

export class FormulaEditing {
	readonly #cm: ColumnModel;
	readonly #settings: RenderSettings;

	/** Holds where the box is open, and on what; unset while it isn't. */
	box = $state<FormulaBox>();

	constructor(cm: ColumnModel, settings: RenderSettings) {
		this.#cm = cm;
		this.#settings = settings;
	}

	/** Opens the box on a new column's formula, or a computed column's. */
	open(box: FormulaBox) {
		this.box = box;
	}

	/** Gives the formula the box opens with: the column's as it stands, a start's, else empty. */
	initial(): string {
		const box = this.box;
		if (!box) return '';
		if (box.start) return box.start.text;
		return (box.name && this.#cm.compute?.[box.name]) || '';
	}

	/** Lists the columns a formula can read here: every column but the one being changed. */
	columns(): string[] {
		const name = this.box?.name;
		return this.#cm.allColumns.filter((c) => c !== name);
	}

	/** Describes the table's items for the box's suggestions and checks: every column but the one being changed. */
	row(): RecordShape {
		return tableShape(this.#cm.rows.slice(0, 200), this.columns());
	}

	/** Counts a column's values, for the box's note on a text that differs from them only in case. */
	valuesOf = (field: string): ReadonlyMap<unknown, number> | undefined =>
		this.columns().includes(field)
			? valueCounts(this.#cm.rows, field)
			: undefined;

	/** Works out what the formula would give for the first items, as the box shows it under the field. */
	preview(name: string, text: string): FormulaPreview {
		if (!this.box || !text.trim()) return {};
		if (!name.trim()) return { error: t('formula.nameNeeded') };
		if (this.columns().includes(name))
			return { error: t('formula.columnExists', { name }) };
		const f = compileFormula(text, {
			timeZone: this.#settings.format.timeZone
		});
		// The box says what's wrong with the text itself; nothing to show until it runs.
		if ('error' in f) return {};
		const rows = this.#cm.rows.slice(0, TRIED);
		const run = computeColumn(rows, f);
		const format = this.#settings.format;
		const options =
			run.kind === 'duration'
				? { format: 'duration' as const, sourceUnit: 'ms' as const }
				: undefined;
		const values = run.values
			.filter((v, i) => !run.errors.has(i) && v !== null)
			.slice(0, SHOWN)
			.map((v) => formatValue(name, v, undefined, format, options).text);
		const first = run.errors.values().next().value;
		if (!values.length && first) return { text: faultText(first) };
		return values.length
			? { text: t('formula.gives', { values: values.join(' · ') }) }
			: {};
	}

	/** Keeps the formula under its name. */
	save(name: string, text: string) {
		const box = this.box;
		if (!box) return;
		this.#cm.setFormula(name.trim(), text.trim(), box.name);
		this.box = undefined;
	}

	/** Takes the computed column away. */
	remove() {
		const box = this.box;
		if (!box?.name) return;
		this.#cm.removeFormula(box.name);
		this.box = undefined;
	}
}
