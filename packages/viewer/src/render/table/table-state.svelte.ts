// Table state (ColumnModel + RowView), decoupled from rendering.
import type { ColumnReads } from '@arbitrary-ui/core/infer/table';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import {
	KEY_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { ViewChoices } from '../../document/view-choices.svelte';
import { tableOfRows, type RenderSettings } from '../context';
import { isPlainObject, valueAt } from '@arbitrary-ui/core/infer/guards';
import { ColumnModel } from './column-model.svelte';
import { segmentsOf, type Comparison } from './comparison';
import { RowView, type TreeSource } from './row-view.svelte';

/** Holds what a table is built from: its data and options, where it sits, and the page's settings. */
export interface TableInput {
	/** Holds the rows as given, before added columns and conversions. */
	rows: () => Row[];
	/** Holds the data's own columns. */
	columns: () => ColumnKey[];
	/** Holds the table's options as given, the document's choices among them. */
	options: () => FieldOptions | undefined;
	path: () => Path;
	settings: RenderSettings;
	/**
	 * Names the table's scope where its options aren't the document's to write (a pivot, a grouped
	 * table): what the reader chooses in it is kept apart and never saved (see ViewChoices).
	 */
	scope?: string;
	/** Says the rows are made from the document's, a group per row: see ColumnModelHost's `gathered`. */
	gathered?: boolean;
	/** Layers options over the resolved ones, e.g. a grouped view's already-converted sums. */
	overrides?: () => Record<string, FieldOptions> | undefined;
	pivot?: () => PivotKind | false;
	/** Gives header names to synthetic columns, e.g. a grouped view's counts. */
	labels?: () => Record<string, string> | undefined;
	/** Pivot only: holds each row key's path segments, for showing keys as a tree. */
	segments?: () => Map<string, string[]> | undefined;
	/** Gives what a diff or pivot says of the rows, where the table shows one. */
	comparison?: () => Comparison | undefined;
	/** Tells whether the host asks this table's tree to start open (RenderSettings.treeOpen). */
	treeOpen?: () => boolean;
	/** Gives what reads the cells of a grouped view's items, for the totals over them. */
	itemReads?: () => ((c: ColumnKey) => ColumnReads) | undefined;
}

/** Holds a table's state: its options as shown, its columns and the rows it shows, with their totals. */
export class TableState {
	/** Holds this table's own choices, for a table shown outside a document. */
	readonly #own = new ViewChoices();
	/**
	 * Gives the reader's choices: those of the document shown now, or this table's own where it is shown
	 * outside one. Read each time: a host that shows another document keeps the table and hands it the
	 * new document's choices.
	 */
	get choices(): ViewChoices {
		return this.#input.settings.choices ?? this.#own;
	}
	readonly scope: string | undefined;
	readonly #input: TableInput;

	/** Holds the table's options as shown: a scoped table's choices laid over the ones it is given. */
	readonly fieldOptions = $derived.by(() => {
		const given = this.#input.options();
		return this.scope === undefined
			? given
			: this.choices.scopedOver(this.scope, this.#input.path(), given);
	});

	/** Builds a pivot's keys as a tree, else the column a `tree` option names, split at its slashes. */
	readonly treeSource = $derived.by((): TreeSource | undefined => {
		if (this.#input.pivot?.()) {
			const segments = this.#input.segments?.();
			return segments
				? {
						column: KEY_COLUMN,
						segments: (r) => segmentsOf(segments, r.key)
					}
				: undefined;
		}
		const column = this.fieldOptions?.tree;
		return column
			? {
					column,
					segments: (r) => {
						const v = r.cells[column];
						const parts =
							typeof v === 'string' || typeof v === 'number'
								? String(v).split('/').filter(Boolean)
								: [];
						return parts.length ? parts : [String(r.key)];
					},
					// A path ending in a slash names a folder, which shows as one even with nothing in it.
					isBranch: (r) => {
						const v = r.cells[column];
						return typeof v === 'string' && v.length > 1 && v.endsWith('/');
					}
				}
			: undefined;
	});

	readonly columns: ColumnModel;
	readonly rows: RowView;

	constructor(input: TableInput) {
		this.#input = input;
		const s = input.settings;
		this.scope = input.scope;
		const pivot = input.pivot ?? (() => false);
		this.columns = new ColumnModel({
			rows: input.rows,
			columns: input.columns,
			fieldOptions: () => this.fieldOptions,
			path: input.path,
			overrides: input.overrides ?? (() => undefined),
			pivot,
			labels: input.labels ?? (() => undefined),
			settings: s,
			choices: () => this.choices,
			scope: input.scope,
			gathered: input.gathered,
			comparison: input.comparison
		});
		this.rows = new RowView({
			columns: this.columns,
			fieldOptions: () => this.fieldOptions,
			pivot,
			tree: () => this.treeSource,
			// The comparison with computed columns' changes in it, once their formulas ran on the first file.
			comparison: () => this.columns.comparison,
			settings: s,
			treeOpen: input.treeOpen,
			itemReads: input.itemReads,
			count: (n) => formatCount(n, s.format.locale),
			stated: () => {
				// The file's own totals for a CSV's table (RenderSettings.tables).
				const totals = tableOfRows(s, input.path())?.totals;
				const rows = totals && valueAt(s.root, totals);
				return Array.isArray(rows) ? rows.filter(isPlainObject) : undefined;
			}
		});
	}
}

/**
 * Gives the settings a table needs where no page draws it (the report, a spec): the document's
 * options as shown and its schema's under them, the reader's format, and the document for `$ref`s.
 */
export const settingsApart = (o: {
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
	format: FormatOptions;
	root?: unknown;
	/** Holds the document's .NET `$id`s (see RenderSettings.ids); an empty map for other documents. */
	ids: Map<string, unknown>;
	/** Marks a document read as a log (see RenderSettings.log). */
	log?: boolean;
}): RenderSettings => ({
	auiOptions: o.auiOptions,
	schemaOptions: o.schemaOptions,
	format: o.format,
	root: o.root,
	ids: o.ids,
	log: o.log,
	markPaths: false
});
