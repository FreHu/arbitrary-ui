import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { baseCurrency } from '@arbitrary-ui/core/infer/values/convert';
import { isEmpty, isPlainObject } from '@arbitrary-ui/core/infer/guards';
import {
	itemKeyField,
	itemNote,
	noteOn,
	noteShown,
	withNote
} from '@arbitrary-ui/core/infer/notes';
import {
	EACH,
	parsePattern,
	pathPattern,
	type FieldOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import {
	isComparedColumn,
	columnKey,
	isPrimitive,
	isSeries,
	VALUE_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { aggregatesFor, columnText } from '@arbitrary-ui/core/infer/table';
import {
	groupSegments,
	type TreeGroup
} from '@arbitrary-ui/core/infer/shapes/tree';
import { copyText } from '../clipboard';
import { canSave } from '../download';
import {
	chartItems,
	columnMenuItems,
	columnOffers,
	columnSections,
	filterFooter,
	groupItems,
	lookItems,
	moreItems,
	noteItems,
	ownsFieldOptions,
	valueNaming,
	type ColumnFacts,
	type ValueNaming
} from './column-menu';
import type { PlaceOf } from './cells';
import type { ColumnModel } from './column-model.svelte';
import type { FigureOf, Leaving } from './picked-copy';
import { choiceBase } from '../../document/view-choices.svelte';
import { untrack } from 'svelte';
import { samePath, type RenderSettings } from '../context';
import { likelySeparator } from '@arbitrary-ui/core/infer/list-separator';
import { filledSample } from '@arbitrary-ui/core/infer/sample.svelte';
import { unnestPattern } from '@arbitrary-ui/core/infer/unnest';
import { below } from '../floating';
import type { MenuItem, MenuOption } from '../menu';
import {
	commandItems,
	commandsOn as hostCommandsOn,
	pickedOn as hostPickedOn,
	rowMenuItems,
	type FieldClose,
	type RowEdit
} from './row-commands';
import type { RowView } from './row-view.svelte';
import {
	sidePanel,
	type PanelSource,
	type SidePanel
} from '../side-panel.svelte';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import type { CellEditing } from './cell-editing.svelte';
import { FormulaEditing } from './formula-editing.svelte';
import { formulaStarts, type FormulaStart } from './formula-starts';
import type { RowSelection } from './selection.svelte';
import type { ChartChoice, TableChartState } from './table-charts.svelte';
import type { PinSide } from './table-columns';
import {
	columnsItems,
	uniqueAmong,
	type DetailLine,
	type Uniqueness
} from './table-menu';
import { sidePattern } from './compare-field-items';
import {
	fieldChoices,
	hasSettings,
	type FieldSettings,
	type MaskPlace
} from './field-panel';

/**
 * Puts what changes the file on a line of its own right under the menu's title: with Edit on, that is what the reader
 * opened it for, and a long menu keeps what is at its end out of sight.
 */
function withChanges(
	items: MenuItem[],
	{ options, note }: { options: MenuOption[]; note?: string }
): MenuItem[] {
	if (!options.length) return items;
	const line = { label: t('document.edit'), options, note };
	const [first] = items;
	return first && 'title' in first
		? [first, line, ...items.slice(1)]
		: [line, { separator: true }, ...items];
}

/** Describes what a table hands its menus: its parts, its props, and what the menus do to it. */
export interface TableMenusHost {
	settings: RenderSettings;
	columns: ColumnModel;
	rows: RowView;
	selection: RowSelection;
	charts: TableChartState;
	count: (n: number) => string;
	path: () => Path;
	fieldOptions: () => FieldOptions | undefined;
	/** Finds where cells sit in the document, for rows gathered from many places. */
	placeOf: () => PlaceOf | undefined;
	pivot: () => PivotKind | false | undefined;
	/** Is false for a grouped view's own table, which shouldn't be grouped again. */
	groupable: () => boolean;
	/** Lists columns the caller calculated, e.g. a grouped view's counts and sums. */
	calculated: () => ColumnKey[] | undefined;
	/** Gives rows as a copy takes them (picked-copy.ts). */
	leaving: Leaving;
	figureOf: () => FigureOf | undefined;
	/** Gives the comparison's lines for a field, where the table shows one. */
	compareItems: () =>
		| ((column: ColumnKey, row: Row['key'] | undefined) => MenuItem[])
		| undefined;
	/** Gives the way to the table as written in the file; unset, the menus don't offer it. */
	code: () => (() => void) | undefined;
	/** Gives the split into a row per object of a column's lists; unset, the menus don't offer it. */
	split: () => ((c: ColumnKey) => void) | undefined;
	/** Holds the scrolling box, which copies go out near. */
	box: () => HTMLElement | undefined;
	/** Holds the table itself, where Copy as… opens from the keyboard. */
	grid: () => HTMLElement | undefined;
	/** Tells whether the table shows its toolbar. */
	toolbar: () => boolean;
	maximized: () => boolean;
	setMaximized: (on: boolean) => void;
	summarizing: () => boolean;
	toggleSummarizing: () => void;
	/** Gives the switch of the charts under the headings (value distributions); undefined where it would change nothing. */
	distributions: () => { on: boolean; toggle: () => void } | undefined;
	groupOn: (c: ColumnKey) => void;
	/** Lists a grouped view's charts, for its table's … menu; unset elsewhere. */
	groupCharts: () => ChartChoice[] | undefined;
	expandAll: (c: ColumnKey) => { all: boolean; toggle: () => void } | undefined;
	/** Turns every row matching the search into CSV, in the current sort. */

	downloadCsv: () => void;
	/** Lists the Copy as… menu: over the picked block, or `all` the matching items in every column. */
	copyAsItems: (all: boolean) => MenuItem[];
	revealColumn: (c: ColumnKey) => Promise<Element | undefined>;
	/** Gives the editing of the cells, which the menus start changes of rows and columns on. */
	editing: () => CellEditing;
}

/** Holds where a table's menu is open and what it was opened on. */
/** Describes a chip above the table saying what went wrong with a formula: its words, and what a click opens. */
export interface FormulaProblemChip {
	text: string;
	/** Says what a click does, where it isn't opening the formula. */
	title?: string;
	/** Opens the formula, or a menu of what to do; absent where the formula is only in the aui file. */
	open?: (e: MouseEvent) => void;
}

export interface TableMenu {
	x: number;
	y: number;
	column?: ColumnKey;
	cell?: unknown;
	/** Holds the right-clicked cell's row, which formats its value (a currency beside an amount). */
	cells?: Row['cells'];
	/** Holds the right-clicked row, for the host's own actions on it. */
	row?: Row['key'];
	/**
	 * Names the formula a chip's menu is about, and which: one named as a column the data has
	 * (`clash`), or a check some items differ from (`check`).
	 */
	formula?: { name: string; offers: 'clash' | 'check' };
	/** Marks a column's menu a digit opened: the menu itself takes the keyboard, not its first item. */
	digit?: true;
	/** Marks a menu opened from the toolbar's columns button: the column list. */
	columns?: true;
	/** Holds the right-clicked group line of a tree, for the host's actions on it and opening all below. */
	group?: TreeGroup;
	/** Marks a menu opened from the toolbar's … button: `all` its tools, `code` only the way to code (a small table's). */
	more?: 'all' | 'code';
	/** Marks the Copy as… menu: the formats to copy the picked block in, or all the matching items. */
	copyAs?: 'picked' | 'all';
	/**
	 * Marks the chart picker: from a column's filter, the charts about that column; from the toolbar's
	 * Chart button, with no column, every chart the table can draw.
	 */
	charts?: { column?: ColumnKey };
	/** Marks a heading menu opened from its filter's More: it leaves out Filter, open already. */
	fromFilter?: true;
}

/** Holds a note being written: where its popup opens, on which item, and on which field (none: the item). */
interface NoteEditing {
	x: number;
	y: number;
	key: string;
	field?: string;
	title: string;
}

/**
 * Holds a table's menus and the popups they open: the right-click and toolbar menus, a column's
 * settings panel, notes on items, renaming a column, and a host's commands on a row.
 */
export class TableMenus {
	#host: TableMenusHost;

	/** Holds the open menu; unset while none is. */
	menu = $state<TableMenu>();
	noteEditing = $state<NoteEditing>();
	/** Holds the column whose settings panel is open, and the row it was opened on, for the previews. */
	settingsOf = $state<{ column: ColumnKey; row?: Row['key'] }>();
	/** Holds the column whose heading shows as a field to rename it. */
	renaming = $state<ColumnKey>();

	/** Holds the formulas being written in the header's formula row. */
	readonly formulas: FormulaEditing;

	/**
	 * Tells whether the table takes formulas: only where its rows are the data's items, and the host
	 * offers the tools for reading data (not a folder's listing).
	 */
	get formulable(): boolean {
		return this.#host.groupable() && this.#dataTools;
	}
	/**
	 * Lists every chart the table can draw, which the toolbar's Chart button offers: its own
	 * (TableChartState.choices), and a grouped view's group charts. Empty, the button doesn't show.
	 */
	get chartChoices(): ChartChoice[] {
		const h = this.#host;
		return [
			...h.charts.choices(undefined, !!h.pivot()),
			...(h.groupCharts() ?? [])
		];
	}
	/** Tells whether the host offers the tools for reading data: formulas, summaries, the code. */
	get #dataTools(): boolean {
		return this.#host.settings.dataTools !== false;
	}
	/** Holds the viewer's side panel, which this table shows its columns and settings in. */
	readonly #panel: SidePanel;

	/** Describes this table to the side panel: its columns, and the settings of the column picked. */
	readonly panelSource: PanelSource;

	constructor(host: TableMenusHost) {
		this.#host = host;
		this.formulas = new FormulaEditing(host.columns);
		this.#panel = sidePanel();
		const cm = host.columns;
		this.panelSource = {
			get title() {
				const last = host.path().at(-1);
				return typeof last === 'string'
					? keyLabel(last, host.settings.format)
					: t('sidePanel.thisTable');
			},
			columns: () => {
				const shown = cm.columns.length;
				return cm.available.map((c) => {
					const hidden = cm.isHidden(c);
					return {
						key: c,
						label: cm.labelOf(c),
						kind: cm.fieldKindOf(c),
						shown: !hidden,
						last: !hidden && shown <= 1,
						pinned: cm.pinSide(c),
						detail: cm.isDetail(c),
						settings: hasSettings(this.#settingsFor(c))
					};
				});
			},
			toggle: (c) => this.#toggleColumn(columnKey(c)),
			move: (c, to) => cm.moveColumn(c, to),
			toggleDetail: (c) => cm.toggleDetail(columnKey(c)),
			// As the column chooser offers it: while a column is hidden, or the items show as cards.
			showAll: () =>
				cm.hiddenCount || cm.cards ? () => this.#showAllColumns() : undefined,
			select: (c) => (this.settingsOf = { column: columnKey(c) }),
			settings: () => this.#openSettings,
			closeSettings: () => (this.settingsOf = undefined)
		};
		// A table that goes away takes its panel with it.
		$effect(() => () => this.#panel.forget(this.panelSource));
	}

	/** Tells whether the side panel shows this table. */
	get panelOpen(): boolean {
		return this.#panel.source === this.panelSource;
	}

	/** Opens the side panel on this table, or closes it when it shows this table already. */
	togglePanel() {
		if (this.panelOpen) this.#panel.close();
		else this.openPanel();
	}

	/** Opens the side panel on this table's columns, and on a column's settings when one is named. */
	openPanel(column?: ColumnKey, row?: Row['key']) {
		if (column) this.settingsOf = { column, row };
		this.#panel.show(
			this.panelSource,
			this.#host.box()?.closest<HTMLElement>('.au-table-block') ?? undefined
		);
	}

	/** Shows every column again, as columns: the items leave cards too. */
	#showAllColumns() {
		const cm = this.#host.columns;
		if (cm.cards) cm.setCards(false);
		for (const c of cm.available) cm.setHidden(c, false);
	}

	/** Shows a hidden column, or hides a shown one; among cards, a column shown again joins them. */
	#toggleColumn(c: ColumnKey) {
		const cm = this.#host.columns;
		if (cm.isHidden(c) && cm.cards) cm.toggleDetail(c);
		else cm.setHidden(c, !cm.isHidden(c));
	}

	/** Gives what removes a column the reader added: one from inside a field, or a computed one. */
	#removerOf(column: ColumnKey): (() => void) | undefined {
		const cm = this.#host.columns;
		if (cm.addedByReader(column)) return () => cm.removeAddedColumn(column);
		if (cm.isFormula(column)) return () => cm.removeFormula(column);
		return undefined;
	}

	/** Puts the keys into `name`'s formula in the formula row, or adds a new column to write one for. */
	#openFormula(name?: string) {
		if (name === undefined) this.formulas.add();
		else this.formulas.focus(name);
	}

	/**
	 * Lists what went wrong with the table's formulas for the chips above it, each putting the keys into
	 * its formula in the formula row. A column's link formula is in the aui file, and so is an option that names a
	 * column the table lacks: their chips only tell.
	 */
	formulaProblems(): FormulaProblemChip[] {
		return this.#host.rows.formulaProblems.map((p) => {
			const { offers } = p;
			if (offers === 'link' || offers === 'option') return { text: p.text };
			if (!offers)
				return { text: p.text, open: () => this.formulas.focus(p.name) };
			return {
				text: p.text,
				title: t(
					offers === 'clash' ? 'formula.clashOpen' : 'formula.checkOpen'
				),
				open: (e) => {
					const r = (e.currentTarget as Element).getBoundingClientRect();
					this.menu = {
						x: r.left,
						y: r.bottom,
						formula: { name: p.name, offers }
					};
				}
			};
		});
	}

	/** Lists what a formula's chip offers: for one named as a column the data has, what it does instead; for a check, its values or its end. */
	#formulaItems({
		name,
		offers
	}: NonNullable<TableMenu['formula']>): MenuItem[] {
		const cm = this.#host.columns;
		return offers === 'clash'
			? [
					{
						label: t('formula.clashCheck'),
						onclick: () => cm.checkWithFormula(name)
					},
					{
						label: t('formula.clashInstead'),
						onclick: () => cm.showFormulaInstead(name)
					},
					{
						label: t('formula.clashRemove'),
						onclick: () => cm.removeFormula(name)
					}
				]
			: [
					{
						label: t('formula.checkAsColumn'),
						onclick: () => cm.showCheckAsColumn(name)
					},
					{
						label: t('formula.checkRemove'),
						onclick: () => cm.removeCheck(name)
					}
				];
	}

	/**
	 * Names the field this table's items are told apart by, which notes on them are kept by: the one
	 * comparing matches them by, else the best key the rows have. None in a pivot or a group's table,
	 * whose rows aren't the data's items, or where no field's values are all different.
	 */
	readonly noteKeyField = $derived.by(() => {
		const h = this.#host;
		if (h.pivot() || !h.groupable()) return undefined;
		const fieldOptions = h.fieldOptions();
		const by = fieldOptions?.compare ? fieldOptions.compare.by : undefined;
		return itemKeyField(
			h.columns.rows.map((r) => r.cells),
			by
		) as ColumnKey | undefined;
	});
	readonly notes = $derived.by(() => this.#host.fieldOptions()?.notes);

	/** Holds the editing of the text as it is when the menu opens: its row and column are that text's. */
	readonly #editing = $derived.by(() =>
		this.menu ? untrack(() => this.#host.settings.edit?.started()) : undefined
	);

	// Derives the items so check marks follow toggles while the menu stays open.
	readonly items = $derived.by((): MenuItem[] => {
		const menu = this.menu;
		if (!menu) return [];
		const h = this.#host;
		const { group } = menu;
		if (group)
			return groupItems(
				commandItems(
					h.settings.groupCommands?.(h.path(), groupSegments(group)) ?? []
				),
				(open) => h.rows.setOpenBelow(group, open)
			);
		if (menu.formula) return this.#formulaItems(menu.formula);
		if (menu.columns) return this.#columnList();
		if (menu.charts)
			return chartItems(
				menu.charts.column === undefined
					? this.chartChoices
					: h.charts.choices(menu.charts.column, !!h.pivot())
			);
		if (menu.more)
			return moreItems(menu.more, {
				groupBy: { columns: this.#groupColumns(), group: h.groupOn },
				code: this.#dataTools ? h.code() : undefined,
				header: this.#header(),
				selecting: h.selection.on,
				setSelecting: (on) => h.selection.setOn(on),
				summarizable: h.groupable() && this.#dataTools,
				summarizing: h.summarizing(),
				toggleSummarizing: h.toggleSummarizing,
				distributions: this.#dataTools ? h.distributions() : undefined,
				maximized: h.maximized(),
				setMaximized: h.setMaximized
			});
		if (menu.copyAs) return h.copyAsItems(menu.copyAs === 'all');
		// A row the host acts on (a file) gets its commands alone; its column's menu stays on the heading.
		const host = this.#hostRowItems(menu.row);
		return host.length
			? host
			: withChanges(
					this.#buildMenu(menu.column, menu.cell, menu.cells, menu.row),
					this.#changes(menu.column, menu.row)
				);
	});

	/**
	 * Lists what changes the table's rows and columns in the file, while Edit is on: on a row, on a column
	 * written in the text.
	 */
	#changes(
		column: ColumnKey | undefined,
		row: Row['key'] | undefined
	): { options: MenuOption[]; note?: string } {
		const h = this.#host;
		const edit = this.#editing;
		const cells = h.editing();
		if (!edit) return { options: [] };
		const items: MenuOption[] = [];
		const item = row === undefined ? undefined : cells.itemOf(row, edit);
		if (item)
			items.push({
				label: t('table.deleteItem'),
				disabled: 'refused' in item,
				onclick: () => {
					if ('at' in item) cells.run(edit.deleteItem(item.at));
				}
			});
		const names = cells.columns;
		if (column !== undefined && names?.includes(column))
			items.push(
				{
					label: t('table.addColumnAfter'),
					onclick: () => cells.nameNewColumn(column, edit, row)
				},
				{
					label: t('table.renameColumn'),
					onclick: () => cells.renameColumn(column, edit)
				},
				{
					label: t('table.deleteColumn'),
					disabled: names.length < 2,
					onclick: () => cells.run(edit.deleteColumn(h.path(), column))
				}
			);
		return {
			options: items,
			note: item && 'refused' in item ? item.refused : undefined
		};
	}

	/** Describes the column whose settings are open. */
	readonly #openSettings = $derived.by(() => {
		const opened = this.settingsOf;
		return opened && this.#host.columns.available.includes(opened.column)
			? this.#settingsFor(opened.column, opened.row)
			: undefined;
	});

	/** Describes a column to its settings panel (field-panel.ts), its previews from `row` where one is given. */
	#settingsFor(column: ColumnKey, row?: Row['key']): FieldSettings {
		const h = this.#host;
		const cm = h.columns;
		const title = h.fieldOptions()?.title;
		const label = cm.labelOf(column);
		return {
			id: column,
			title: label,
			label,
			kind: cm.fieldKindOf(column),
			own: cm.columnOptions.get(column),
			choices: this.#choicesOf(column),
			values: () => {
				const shown = this.#formatSample(column, row);
				return {
					key: column,
					type: cm.typeOf(column),
					sample: shown && { value: shown.value, parent: shown.cells },
					writtenSample: this.#maskSample(column, row),
					format: h.settings.format,
					fromText: !!h.settings.cells?.splits(h.path()) && this.#isOwn(column),
					// What the heading's mark says, judged on the column's first value, not the sample's.
					unclearFix: cm.unclearFix[cm.columns.indexOf(column)]
				};
			},
			// Beside the value only in cards and among several details.
			labelled: cm.isDetail(column) && (cm.cards || cm.details.length > 1),
			column: {
				looks: () => this.#columnLooks(column),
				namesItems: {
					on: title === column,
					toggle: () =>
						h.settings.choices?.set(
							h.path(),
							'title',
							title === column ? null : column
						)
				}
			}
		};
	}

	/** Opens a column's menu where it was right-clicked; the table's own where no column was. */
	columnMenu = (
		e: MouseEvent,
		column: ColumnKey | undefined,
		cell?: unknown,
		cells?: Row['cells'],
		row?: Row['key']
	) => {
		// Something inside the cell opened its own menu: an object's field, a table in it.
		if (e.defaultPrevented) return;
		e.preventDefault();
		this.menu = { x: e.clientX, y: e.clientY, column, cell, cells, row };
	};

	/** Opens a group line's menu where it was clicked, or under its button from the keyboard. */
	openGroupMenu(e: MouseEvent, g: TreeGroup) {
		e.preventDefault();
		const button = (e.currentTarget as Element).querySelector('.group-toggle');
		const at =
			e.clientX || e.clientY || !button
				? { x: e.clientX, y: e.clientY }
				: below(button);
		this.menu = { ...at, group: g };
	}

	/** Opens the column's menu under its heading as a right-click there would. */
	async headerMenu(column: ColumnKey) {
		const asked = ++this.#asked;
		const th = await this.#host.revealColumn(column);
		if (!th || asked !== this.#asked) return;
		const r = th.getBoundingClientRect();
		this.menu = { x: r.left, y: r.bottom, column, digit: true };
	}

	/** Counts the menus asked for by a digit: one asked for before the last, or taken back, doesn't open. */
	#asked = 0;

	/** Closes the menu a digit opened, or keeps the one it asked for from opening. */
	dropDigitMenu() {
		this.#asked++;
		if (this.menu?.digit) this.menu = undefined;
	}

	/** Opens Copy as… at the keyboard's cell, else at the top of the table: Ctrl+Shift+C. */
	openCopyAs(at?: Element) {
		const grid = this.#host.grid();
		const anchor =
			at
			?? grid?.querySelector('.au-active-cell')
			?? grid?.querySelector('.au-active')
			?? grid;
		const r = anchor?.getBoundingClientRect();
		if (r) this.menu = { x: r.left, y: r.bottom, copyAs: 'picked' };
	}

	/** Gives the key a row's item is kept by in the notes; none where the table has no key field. */
	#itemKeyOf(row: Row): string | undefined {
		if (this.noteKeyField === undefined) return undefined;
		const v = row.cells[this.noteKeyField];
		return isPrimitive(v) && v !== null ? String(v) : undefined;
	}

	/** Finds the note a cell shows: the item's on its key field's cell, else the value's. */
	noteText(row: Row, c: ColumnKey): string | undefined {
		// Without notes there's nothing to find: no cell asks for the key field, which reads every row.
		if (!this.notes) return undefined;
		return noteShown(this.notes, row.cells, this.noteKeyField, String(c));
	}

	/** Gives the text of the note being written, as it was before; empty for a new one. */
	editedNote(): string {
		const ne = this.noteEditing;
		const field = this.noteKeyField;
		if (!ne || field === undefined) return '';
		return (
			(ne.field
				? noteOn(this.notes, ne.key, ne.field)
				: itemNote(this.notes, ne.key, field)) ?? ''
		);
	}

	/** Keeps the note being written as `text`, and closes its popup. */
	saveNote(text: string) {
		const ne = this.noteEditing;
		const field = this.noteKeyField;
		if (ne && field !== undefined) {
			const notes = withNote(this.notes, ne.key, ne.field, text, field);
			this.#host.columns.setTableOption(
				'notes',
				Object.keys(notes).length ? notes : null
			);
		}
		this.noteEditing = undefined;
	}

	/** Lists a right-clicked row's Note line, only where the host can save notes (noteItems). */
	#rowNotes(column: ColumnKey, row: Row['key'] | undefined) {
		const h = this.#host;
		if (
			row === undefined
			|| !h.settings.savesView
			|| h.pivot()
			|| !h.groupable()
		)
			return [];
		const line = h.columns.rows.find((r) => r.key === row);
		if (!line) return [];
		const keyField = this.noteKeyField;
		if (keyField === undefined) return noteItems({ keyed: false });
		const at = { x: this.menu?.x ?? 0, y: this.menu?.y ?? 0 };
		const key = this.#itemKeyOf(line)!;
		const label = h.columns.labelOf(column);
		const open = (field?: string) =>
			(this.noteEditing = {
				...at,
				key,
				field,
				title: field
					? t('notes.onValue', { field: label, item: key })
					: t('notes.onItem', { item: key })
			});
		return noteItems({
			keyed: true,
			onValue: column !== keyField,
			valueNote: noteOn(this.notes, key, String(column)),
			itemNote: itemNote(this.notes, key, keyField),
			openValue: () => open(String(column)),
			openItem: () => open()
		});
	}

	/** Makes what sets the column's field options, where ownsFieldOptions allows it and the view can be saved. */
	#choicesOf(column: ColumnKey) {
		const h = this.#host;
		if (!this.#isOwn(column)) return undefined;
		return fieldChoices(
			h.settings,
			[...h.path(), EACH, column],
			this.#maskPlaceOf(column)
		);
	}

	/**
	 * Finds where a mask on the column goes when the data has no such column at the table's path: on the field's name,
	 * or on its path in the data where the name reads as a path. Undefined where the column is the data's as shown,
	 * 'none' where it is no field of the data.
	 */
	#maskPlaceOf(column: ColumnKey): MaskPlace | 'none' | undefined {
		const h = this.#host;
		const name = String(column);
		const path = h.path();
		const readsAsPath = !!parsePattern(name);
		// Two lists compared: at a side, in every row.
		if (h.columns.comparison)
			return {
				key: readsAsPath ? sidePattern(path, [EACH, name]) : name,
				at: [...path, EACH, EACH, name]
			};
		const lists = h.fieldOptions()?.unnest;
		const [row] = h.columns.rows;
		const place = lists?.length && row && h.placeOf()?.(row.key, column);
		if (!place) return undefined;
		const at = [...path, ...unnestPattern(lists), EACH, name];
		// A column that names what a row sat in is no field, but the list's name: a mask on that would hide all of it.
		if (place.length !== at.length) return 'none';
		return { key: readsAsPath ? pathPattern(at) : name, at };
	}

	/** Tells whether the column is the data's own, with options of its own (ownsFieldOptions). */
	#isOwn(column: ColumnKey) {
		const h = this.#host;
		const cm = h.columns;
		return ownsFieldOptions(column, {
			pivot: !!h.pivot(),
			groupable: h.groupable(),
			added: cm.addedColumns.includes(column),
			converted: cm.convertedFrom.has(column),
			calculated: !!h.calculated()?.includes(column)
		});
	}

	/** Lists how the column's values look in the table: its colors, dates' style and sparklines. */
	#columnLooks(column: ColumnKey) {
		const cm = this.#host.columns;
		return lookItems({
			range: cm.ranges[cm.columns.indexOf(column)],
			measure: cm.kindOf(column) === 'measure',
			scale: cm.scaleOf(column),
			setScale: (sc) => cm.setScale(column, sc),
			span: this.#spanSetter(column),
			// With the zone they were written in, where the column's options can be set (settingsPanel).
			date: cm.isDateColumn(column) && !this.#choicesOf(column),
			dateFormat: cm.columnOptions.get(column)?.dateFormat ?? 'auto',
			setDateFormat: (style) => cm.setDateFormat(column, style),
			sparkline: this.#sparklineOption(column)
		});
	}

	/**
	 * Makes the column's language the source, or takes that back. The document's own option, though a
	 * comparison's others are kept apart: Save view writes it.
	 */
	#sourceLanguage(column: ColumnKey) {
		const h = this.#host;
		const source = h.rows.sourceLanguage;
		const { choices } = h.settings;
		if (source === undefined || !choices || !isComparedColumn(column))
			return undefined;
		const on = column === source;
		return {
			on,
			toggle: () => {
				if (on)
					choices.putBack(h.path(), 'sourceLanguage', choiceBase(h.settings));
				else choices.set(h.path(), 'sourceLanguage', column);
			}
		};
	}

	/** Offers "Show as sparkline" where the column holds number-series lists or already uses it. */
	#sparklineOption(column: ColumnKey) {
		const cm = this.#host.columns;
		const on = cm.columnOptions.get(column)?.view === 'sparkline';
		const has =
			on
			|| filledSample(cm.rows, column, 100).some((r) =>
				isSeries(r.cells[column])
			);
		if (!has) return undefined;
		return {
			on,
			toggle: () =>
				on
					? cm.putBackColumnOption(column, 'view')
					: cm.setColumnOption(column, 'view', 'sparkline')
		};
	}

	/** Gives how the first line of this table's text is read, where it is a CSV's one table. */
	#header() {
		const h = this.#host;
		const header = h.settings.cells?.header;
		return header
			&& h.groupable()
			&& !h.pivot()
			&& samePath(header.at, h.path())
			? header
			: undefined;
	}

	/** Offers splitting the column's cells into lists, where they are the file's own text and most pack several items, or are split already. */
	#listSplit(column: ColumnKey) {
		const h = this.#host;
		const cm = h.columns;
		if (!h.settings.cells?.splits(h.path()) || !this.#isOwn(column))
			return undefined;
		const set = cm.columnOptions.get(column)?.separator;
		const separator =
			set
			?? likelySeparator(
				filledSample(cm.rows, column, 100).map((r) => r.cells[column])
			);
		if (!separator) return undefined;
		return {
			separator,
			on: set !== undefined,
			toggle: () => {
				// A filter by whole cells would match no list, nor one by items the text.
				cm.setColumnOption(column, 'filter', undefined);
				if (set === undefined)
					cm.setColumnOption(column, 'separator', separator);
				else cm.putBackColumnOption(column, 'separator');
			}
		};
	}

	/** Lets the column's filter rename its values and color its chips, where #choicesOf allows them. */
	namingOf(column: ColumnKey): ValueNaming | undefined {
		const set = this.#choicesOf(column)?.set;
		const cm = this.#host.columns;
		return (
			set
			&& valueNaming(cm.fieldKindOf(column), cm.columnOptions.get(column), set)
		);
	}

	/** Makes the Color line's range field, where #choicesOf allows it: numbers bare, so typing them back reads them. */
	#spanSetter(column: ColumnKey) {
		const set = this.#choicesOf(column)?.set;
		if (!set) return undefined;
		return {
			current: this.#host.columns.columnOptions.get(column)?.range,
			text: (n: number) => String(Number(n.toPrecision(6))),
			set: (span: [number, number] | undefined) => set('range', span)
		};
	}

	/**
	 * Finds a value of the column as it shows, with its row, for the formats' previews: the right-clicked
	 * row's, else the first filled one in the order shown.
	 */
	#formatSample(column: ColumnKey, row: Row['key'] | undefined) {
		const h = this.#host;
		const rows =
			row === undefined
				? filledSample(h.rows.sorted, column, 1)
				: h.columns.rows.filter((r) => r.key === row);
		for (const r of rows) {
			const value = r.cells[column];
			if (!isEmpty(value)) return { value, cells: r.cells };
		}
		return undefined;
	}

	/**
	 * Finds a value of the column as written in the file, for the masks' previews: the right-clicked row's,
	 * else the first filled one in the order shown.
	 */
	#maskSample(
		column: ColumnKey,
		row: Row['key'] | undefined
	): string | number | undefined {
		const h = this.#host;
		const keys =
			row === undefined
				? filledSample(h.rows.sorted, column, 50).map((r) => r.key)
				: [row];
		for (const key of keys) {
			const v = h.settings.unmasked?.([...h.path(), key, column]);
			if ((typeof v === 'string' && v !== '') || typeof v === 'number')
				return v;
		}
		return undefined;
	}

	/** Gives the field a column's heading shows as: for its name in the file, else for its label. */
	headingField(
		c: ColumnKey
	): { edit: RowEdit; done: (how: FieldClose) => void } | undefined {
		const cells = this.#host.editing();
		const edit = cells.namingIn(c);
		if (edit) return { edit, done: cells.closeNaming };
		const label = this.renaming === c ? this.renameEdit(c) : undefined;
		return label && { edit: label, done: () => (this.renaming = undefined) };
	}

	/**
	 * Makes the edit that renames a column from its heading, as the `label` option: empty text gives the
	 * name back. None where #choicesOf allows no options.
	 */
	renameEdit(c: ColumnKey): RowEdit | undefined {
		if (this.#host.columns.isFormula(c)) return this.#formulaRename(c);
		const set = this.#choicesOf(c)?.set;
		if (!set) return undefined;
		const label = this.#host.columns.labelOf(c);
		return {
			column: String(c),
			value: label,
			label: t('common.newNameFor', { name: label }),
			save: (text) => {
				set('label', text || undefined);
				return Promise.resolve(undefined);
			}
		};
	}

	/** Makes the edit that renames a computed column from its heading: the formula's name, not a label over it. */
	#formulaRename(c: ColumnKey): RowEdit {
		const label = this.#host.columns.labelOf(c);
		return {
			column: String(c),
			value: String(c),
			label: t('common.newNameFor', { name: label }),
			save: (text) => Promise.resolve(this.formulas.rename(String(c), text))
		};
	}

	/** Lists the host's commands on a row; none in a pivot, whose rows are no row of the data. */
	commandsOn = (row: Row['key']) =>
		this.#host.pivot()
			? []
			: hostCommandsOn(this.#host.settings.rowCommands, this.#host.path(), row);

	/** Lists the host's commands on several picked rows at once. */
	pickedOn = (rows: readonly Row[]) =>
		this.#host.pivot()
			? []
			: hostPickedOn(
					this.#host.settings.pickedCommands,
					this.#host.path(),
					rows
				);

	/**
	 * Lists the host's commands on the right-clicked row, which then make its whole menu: on all the
	 * picked rows when it is one of several picked.
	 */
	#hostRowItems(row: Row['key'] | undefined): MenuItem[] {
		return row === undefined
			? []
			: rowMenuItems(row, this.#host.selection.rows, this.pickedOn, () =>
					commandItems(this.commandsOn(row), this.#host.editing().editOn(row))
				);
	}

	/**
	 * Tells whether a column's numbers are amounts a histogram, a scatter or a conversion takes. Not
	 * in a comparison: its column holds unrelated fields' values.
	 */
	#chartsNumbers(column: ColumnKey) {
		const cm = this.#host.columns;
		return (
			!this.#host.pivot()
			&& (cm.numeric[cm.columns.indexOf(column)]
				|| cm.offersOf(column).includes('measure'))
		);
	}

	/** Tells whether a column holds lists of objects, which "Split into rows" makes rows of. */
	#holdsObjectLists(c: ColumnKey) {
		return this.#host.columns.rows.some((r) => {
			const v = r.cells[c];
			return Array.isArray(v) && v.some(isPlainObject);
		});
	}

	/** Lists the columns the … menu offers to group by: those whose own menu offers Group. */
	#groupColumns() {
		const h = this.#host;
		const cm = h.columns;
		if (h.pivot() || !h.groupable()) return [];
		return cm.columns
			.filter(
				(c) => columnOffers(this.#factsOf(c, this.#uniqueIn(c)), true).group
			)
			.map((c) => ({ key: c, label: cm.labelOf(c) }));
	}

	/** Tells whether no two rows of a column show the same (uniqueAmong). */
	#uniqueIn(column: ColumnKey) {
		const { columns: cm, settings } = this.#host;
		return uniqueAmong(
			cm.rows,
			column,
			cm.columnOptions.get(column)?.title,
			settings.format.locale
		);
	}

	/** Reads what the column's menus go by from its rows (ColumnFacts). */
	#factsOf(column: ColumnKey, found: Uniqueness): ColumnFacts {
		const cm = this.#host.columns;
		return {
			kind: cm.fieldKindOf(column),
			unique: found === 'all',
			amounts: !!this.#chartsNumbers(column),
			date: cm.isDateColumn(column)
		};
	}

	/** Lists the right-clicked column's menu, or the table's where no column was (columnMenuItems). */
	#buildMenu(
		column: ColumnKey | undefined,
		cell: unknown,
		cells: Row['cells'] | undefined,
		row?: Row['key']
	): MenuItem[] {
		const h = this.#host;
		const sel = h.selection;
		// The column's values from the rows on offer: the selection if any, else all matching.
		const of = sel.on && sel.rows.length ? sel.rows : h.rows.sorted;
		return columnMenuItems({
			heading:
				column === undefined
					? undefined
					: this.#columnHeading(column, cell, cells, row),
			cell,
			copy: {
				value:
					column && cells && row !== undefined
						? h.figureOf()?.({ key: row, cells }, column)?.text
						: undefined,
				text: (s) => {
					copyText(s, h.box());
				},
				column:
					column
					&& ((sep) => {
						copyText(columnText(h.leaving(of), column, sep), h.box());
					}),
				items: {
					// Once this menu has closed, Copy as… opens where it was.
					copyAs: () => {
						const at = this.menu;
						if (!at) return;
						setTimeout(() => {
							this.menu = { x: at.x, y: at.y, copyAs: 'all' };
						});
					},
					...(canSave() && { download: () => h.downloadCsv() })
				}
			},
			code: h.code(),
			header: this.#header(),
			toolbar: h.toolbar(),
			rows: {
				selecting: sel.on,
				onselecting: () => sel.setOn(!sel.on),
				maximized: h.maximized(),
				onmaximized: () => h.setMaximized(!h.maximized())
			},
			formula: h.groupable() ? () => this.#openFormula() : undefined,
			columns: () => this.#columnList(),
			showOnly: this.#showOnly(column, cell, row)
		});
	}

	/**
	 * Gives Show only this for a right-clicked cell holding an object or list: its place in the
	 * document. Not in a pivot, whose cells are no place of the data.
	 */
	#showOnly(
		column: ColumnKey | undefined,
		cell: unknown,
		row: Row['key'] | undefined
	) {
		const h = this.#host;
		const show = h.settings.showOnly;
		if (!show || h.pivot() || column === undefined || row === undefined)
			return undefined;
		if (!isPlainObject(cell) && !Array.isArray(cell)) return undefined;
		// A keyed table's value column is the value under the row's key itself.
		const at =
			column === VALUE_COLUMN ? [...h.path(), row] : [...h.path(), row, column];
		return () => show(at);
	}

	/** Gathers the right-clicked column's own part of its menu: heading, filter, sections, notes. */
	#columnHeading(
		column: ColumnKey,
		cell: unknown,
		cells: Row['cells'] | undefined,
		row: Row['key'] | undefined
	) {
		const h = this.#host;
		const cm = h.columns;
		// Read up to sampleSize() rows as the menu opens, never more: all of a smaller table,
		// certain; a bigger table's first rows, only an option.
		const found = this.#uniqueIn(column);
		const facts = this.#factsOf(column, found);
		const openLine: DetailLine | undefined = cm.isDetail(column)
			? 'open'
			: undefined;
		const detailLine: DetailLine | undefined = cm.isClosedDetail(column)
			? 'closed'
			: openLine;
		return {
			label: cm.labelOf(column),
			description: cm.columnOptions.get(column)?.description,
			kind: facts.kind,
			found,
			rowCount: cm.rows.length,
			count: h.count,
			header: {
				canHide: cm.columns.length > 1,
				hide: () => cm.setHidden(column, true),
				pinned: cm.pinSide(column),
				pin: (side: PinSide | false) => cm.setPin(column, side),
				detail: detailLine,
				setDetail: (line: DetailLine | undefined) =>
					line ? cm.setDetailLine(column, line) : cm.setDetail(column, false)
			},
			filter: h.rows.filters.menuLine(column, cell, cells),
			compare: h.compareItems()?.(column, row) ?? [],
			sections: this.#sectionsOf(
				column,
				facts,
				hasSettings(this.#settingsFor(column))
					? () => this.openPanel(column, row)
					: undefined
			),
			notes: this.#rowNotes(column, row),
			addable: cm.addableFields(column),
			// Only where the rows are the data's items: a group's or a summary's take no formulas.
			formulas: h.groupable()
				? {
						starts: formulaStarts(
							column,
							cm.labelOf(column),
							facts.kind,
							cm.rows.find((r) => r.cells[column] != null)?.cells[column]
						),
						open: (start: FormulaStart) => this.formulas.add(start, column)
					}
				: undefined
		};
	}

	#columnList(): MenuItem[] {
		const cm = this.#host.columns;
		return columnsItems({
			columns: cm.available.map((c) => ({
				key: c,
				label: cm.labelOf(c),
				shown: !cm.isHidden(c),
				detail: cm.isDetail(c)
			})),
			hiddenCount: cm.hiddenCount,
			showAll: () => this.#showAllColumns(),
			toggle: (c) => this.#toggleColumn(c),
			toggleDetail: cm.toggleDetail,
			cards: cm.cards,
			visibleCount: cm.columns.length
		});
	}

	/**
	 * Lists the menu's sections about one column (columnSections), wired to this table; `settings`
	 * opens the column's settings, the Column row's last button.
	 */
	#sectionsOf(
		column: ColumnKey,
		facts: ColumnFacts,
		settings?: () => void
	): MenuItem[] {
		const h = this.#host;
		const cm = h.columns;
		const rv = h.rows;
		const rate = cm.rateField;
		const split = h.split();
		return columnSections({
			settings,
			column,
			facts,
			groupable: h.groupable(),
			pivot: !!h.pivot(),
			filtered: rv.filters.shown.has(column),
			fromFilter: !!this.menu?.fromFilter,
			// Opens where the menu was; the menu closes on click.
			filter: () =>
				this.menu && rv.filters.open(column, this.menu.x, this.menu.y),
			group: () => h.groupOn(column),
			expand: h.expandAll(column),
			charts: h.charts,
			sparkline: this.#sparklineOption(column),
			split: split && (() => split(column)),
			list: this.#listSplit(column),
			objectLists: () => this.#holdsObjectLists(column),
			remove: this.#removerOf(column),
			formula: cm.isFormula(column)
				? () => this.#openFormula(column)
				: undefined,
			source: this.#sourceLanguage(column),
			sort: {
				dir: rv.sortKeys.find((k) => k.column === column)?.dir,
				sortedBy: rv.activeSort && cm.labelOf(rv.activeSort.column),
				inSort: rv.sortKeys.some((k) => k.column === column),
				set: (dir) => (dir ? rv.setSort(column, dir) : rv.setSort(undefined)),
				add: () => rv.addSort(column)
			},
			rate: rate
				? {
						field: rate,
						label: cm.labelOf(rate),
						currency: () => baseCurrency(cm.rows, rate),
						converted: cm.convertedFrom.has(column),
						current: cm.conversionOf(column),
						set: (c) => cm.setConversion(column, c)
					}
				: undefined,
			total: {
				current: cm.aggregateOf(column),
				allowed: aggregatesFor(...cm.offersOf(column)),
				label: (fn) => cm.aggLabel(fn, column),
				set: (fn) => cm.setAggregate(column, fn)
			}
		});
	}

	/** Builds the column's filter footer (filterFooter), wired to this table. */
	footerOf(column: ColumnKey) {
		const h = this.#host;
		const cm = h.columns;
		return filterFooter({
			facts: this.#factsOf(column, this.#uniqueIn(column)),
			groupable: h.groupable(),
			group: () => h.groupOn(column),
			charts: () => h.charts.choices(column, !!h.pivot()),
			chart: (x, y) => {
				this.menu = { x, y, charts: { column } };
			},
			total: {
				current: cm.aggregateOf(column),
				allowed: aggregatesFor(...cm.offersOf(column)),
				set: (fn) => cm.setAggregate(column, fn)
			},
			more: (x, y) => {
				this.menu = { x, y, column, fromFilter: true };
			}
		});
	}
}
