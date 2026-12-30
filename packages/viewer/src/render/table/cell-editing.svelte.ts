// Changes a table's cells in place: over the cell, in the row below it, on its card. Holds the open field and
// what only a table has around it: the row opened for a long text, the keyboard's cell going along, and the
// rows and columns changed from its menus.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { showsNothing } from '@arbitrary-ui/core/infer/guards';
import {
	columnKey,
	isPrimitive,
	VALUE_COLUMN,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { tick, untrack } from 'svelte';
import {
	answersClicks,
	samePath,
	type NotInPlace,
	type RenderSettings,
	type ValueEditing
} from '../context';
import { followValue, HOLDERS, placeAmong } from '../field-edits.svelte';
import { liveWrites } from '../as-typed';
import { inBackground } from '../in-background';
import { sayAt } from '../tooltip.svelte.ts';
import { takeFocus } from '../take-focus';
import { whenFree } from '../when-free';
import {
	changeOf,
	refusalOf,
	takesField,
	likeColumn,
	saveTyped,
	type Change,
	type ShownValue
} from '../value-field';
import { NEW_COLUMN, type ColumnModel } from './column-model.svelte';
import { Clicks, hasOwnClick, SHOWN_ARROW } from './clicks';
import { pickedRange, showsNumbers } from './picked-range';
import type { FieldClose, RowEdit } from './row-commands';
import type { RowSelection } from './selection.svelte';
import type { TableCells } from './table-cells.svelte';
import { LONG_TEXT } from './table-view';

/** Describes what a table hands the editing of its cells. */
export interface CellEditingHost {
	settings: RenderSettings;
	columns: ColumnModel;
	cells: TableCells;
	selection: RowSelection;
	path: () => Path;
	/** Lists rows in screen order over all pages. */
	navRows: () => Row[];
	grid: () => HTMLElement | undefined;
	/** Scrolls a column's heading into view. */
	reveal: (c: ColumnKey) => Promise<unknown>;
	/** Tells whether the rows are the text's: not a pivot's, nor a group's or those of a table split into rows. */
	ownRows: () => boolean;
	/** Has a row show though a search or a filter leaves it out, until either changes: an item just added. */
	keepShown: (row: Row['key']) => void;
	/** Tells whether each cell has its own place in the text, as a group's items do: not a pivot's. */
	ownCells: () => boolean;
	/** Says why the table's values aren't changed one by one in the text (notInPlace). */
	elsewhere: NotInPlace | undefined;
	/** Tells whether each row stands for a group of items. */
	gathered: () => boolean;
}

/**
 * Holds where the keys that closed a field go on, for a table that is drawn anew by the change on its way: a group's,
 * as the change puts the groups in another order. Its next drawing takes it over.
 */
const goingOn = new WeakMap<
	ValueEditing,
	{ around: Around | undefined; c: ColumnKey; how: FieldClose; at: number }
>();

/** Limits how long (ms) that waits: later, the reader is somewhere else. */
const GOES_ON_WITHIN = 1000;

/**
 * Describes where an open field is as it opened, by places in the text: its cell and those above and below it, and
 * its row's place in the table.
 */
interface Around {
	own?: Path;
	up?: Path;
	down?: Path;
	place: number;
}

/** Describes the field for a column's name in the file. */
interface Naming {
	column: ColumnKey;
	edit: RowEdit;
	/** Names the column a new one goes after; unset for a rename. */
	after?: ColumnKey;
	/** Names the row a new column is filled in first. */
	row?: Row['key'];
}

export class CellEditing {
	readonly #host: CellEditingHost;
	readonly clicks = new Clicks();

	/** Holds a row's cell turned into a field: a value being changed, or a host's command (a file renamed in place). */
	open = $state.raw<{ at: Row['key']; edit: RowEdit }>();
	/** Holds the field under the table that asks for a new item's first value. */
	asking = $state.raw<RowEdit>();
	/** Holds what went wrong with the last change to the table's rows or columns. */
	problem = $state<string>();

	/**
	 * Remembers the open field's cell and those above and below it as it opened, by their places in the text, and its
	 * row's place in the table: a change may move its row, or take it out of view, and the keys go on to the row the
	 * reader saw there.
	 */
	#around: Around | undefined;
	/** Remembers a row opened only to change its text, and the cell it had open before. */
	#openedToEdit: { row: Row['key']; was: ColumnKey | undefined } | undefined;
	/** Marks the row whose open text, still being written, closes once it is. */
	#closing: Row['key'] | undefined;

	/** Tells whether the cells are the text's values, each in a place of its own there. */
	readonly #ofText = $derived.by(() => {
		const { elsewhere, ownCells } = this.#host;
		return ownCells() && answersClicks(elsewhere);
	});
	/** Tells whether the table's cells can be changed: Edit is on, and they are the text's values. */
	readonly able = $derived.by(() => !!this.#host.settings.edit && this.#ofText);
	/** Tells whether they could be, were Edit on. */
	readonly #couldBe = $derived.by(() => {
		const { edit, canEdit } = this.#host.settings;
		return !edit && !!canEdit && this.#ofText;
	});

	/**
	 * Says at a cell that Edit is off, or why the cell can't be changed even with it on; tells whether it
	 * said so.
	 */
	sayOff(row: Row, c: ColumnKey): boolean {
		if (!this.#couldBe) return false;
		const el = this.#cellElement(row, c) ?? this.#detailElement(row.key, c);
		if (!el) return false;
		const refused = refusalOf(this.#host.settings, this.#shown(row, c));
		sayAt(el, refused ?? t('table.editOff'));
		return true;
	}

	/**
	 * Lists the table's columns as the text names them while its rows and columns can be changed in
	 * place: editing on, and a table written as one in the text.
	 */
	readonly columns = $derived.by(() => {
		const { settings, ownRows, path } = this.#host;
		return ownRows() ? settings.edit?.table(path()) : undefined;
	});

	/** Names the column a new item of the table is started in, where one can be added: Edit is on, and the text has the list. */
	readonly newItemIn = $derived.by(() => {
		const { settings, ownRows, path, elsewhere } = this.#host;
		return ownRows() && !elsewhere
			? settings.edit?.newItemField(path())
			: undefined;
	});

	/**
	 * Finds the item a row stands for in the text, or why it can't be deleted there. Undefined where the row is no item
	 * and nothing is to be said.
	 */
	itemOf(
		key: Row['key'],
		edit: ValueEditing
	): { at: Path } | { refused: string } | undefined {
		const { columns: cm, cells, elsewhere, ownCells, ownRows } = this.#host;
		if (elsewhere)
			return typeof elsewhere === 'object'
				? { refused: elsewhere.why() }
				: undefined;
		if (!ownCells()) return { refused: t('table.deleteGathered') };
		if (this.#host.gathered()) return { refused: t('table.editGroup') };
		const row = cm.rows.find((r) => r.key === key);
		if (!row) return undefined;
		let at: Path = [...this.#host.path(), key];
		if (!ownRows()) {
			// Gathered from their places in the text: an item where all its cells are of one.
			const places = cm.available.map((c) => {
				const cell = cells.cellPath(row, c);
				return cell.at(-1) === c ? cell.slice(0, -1) : cell;
			});
			if (!places.length || !places.every((p) => samePath(p, places[0])))
				return { refused: t('table.deleteGathered') };
			at = places[0];
		}
		// Hidden whole, it shows as one value in place of its fields.
		if (VALUE_COLUMN in row.cells && this.#host.settings.maskedAt?.(at))
			return { refused: t('value.editMasked') };
		const item = edit.item(at);
		return item?.refused === undefined
			? item && { at }
			: { refused: item.refused };
	}

	constructor(host: CellEditingHost) {
		this.#host = host;
		$effect(() => this.#land());
		$effect(() => this.#showAdded());
		$effect(() => {
			const { edit } = this.#host.settings;
			if (edit) inBackground(tick().then(() => this.#takeOver(edit)));
			return () => {
				const open = untrack(() => this.open);
				const how = open?.edit.saving?.how;
				if (edit && open && how && how !== 'away')
					goingOn.set(edit, {
						around: this.#around,
						c: columnKey(open.edit.column),
						how,
						at: performance.now()
					});
			};
		});
		followValue(
			() => this.open,
			(to) => this.open && this.#rowAt(to, columnKey(this.open.edit.column)),
			(to, edit) => this.#move(to, edit),
			host.grid
		);
		// So do the fields that belong to the table: another one may show here now.
		const itsTable = (to: Path) => samePath(to, host.path()) || undefined;
		followValue(
			() => this.asking && { at: true, edit: this.asking },
			itsTable,
			() => (this.asking = undefined),
			host.grid
		);
		followValue(
			() => this.#naming && { at: true, edit: this.#naming.edit },
			(to) => (this.#hasNamed() ? itsTable(to) : undefined),
			() => this.#name(undefined),
			host.grid
		);
		$effect(() => this.#showNamed());
	}

	/** Opens a host's edit in the row `row`. */
	editOn = (row: Row['key']) => (edit: RowEdit) =>
		(this.open = { at: row, edit });

	/** Gives the field a cell shows as, where it is being changed. */
	at(row: Row, c: ColumnKey): RowEdit | undefined {
		const { open } = this;
		return open?.at === row.key && c === columnKey(open.edit.column)
			? open.edit
			: undefined;
	}

	/**
	 * Changes the cell a click landed on, or says why it can't be; tells whether it did. A cell that opens in
	 * the row below is left to its arrow, or to the click that opened it. A link in a cell is text while
	 * Edit is on (.au-editing), and a click on it is one on the text.
	 */
	press = (e: MouseEvent): boolean => {
		const { selection: sel, grid } = this.#host;
		if (!this.able) return false;
		const target = e.target as Element;
		const at = sel.cellOf(target);
		if (!at || target.closest(HOLDERS) !== grid()) return false;
		if (at.column === NEW_COLUMN) return false;
		const { row, column, cell } = at;
		const v = row.cells[column];
		return (
			this.clicks.starts(e, v, !!target.closest('button, input'))
			&& (typeof v === 'string' || !this.opensAt(row, column))
			&& this.change(row, column, cell)
		);
	};

	/**
	 * Changes a value shown in full on a click: on a card, on its line under the row, or a text open below
	 * its cell.
	 */
	pressIn(e: MouseEvent, row: Row, c: ColumnKey) {
		if (!this.able || this.#host.selection.on) return;
		if (!this.clicks.starts(e, row.cells[c])) return;
		e.stopPropagation();
		this.change(row, c, e.currentTarget as Element);
	}

	/**
	 * Tells whether a row shows a column's value on a line of its own under it, or on its card. An empty
	 * one takes no line, but while Edit is on: there it can be filled.
	 */
	detailShown(row: Row, c: ColumnKey) {
		return (
			this.#host.columns.isDetail(c)
			&& (!showsNothing(row.cells[c])
				|| (this.able && isPrimitive(row.cells[c])))
		);
	}

	/** Finds the element of a value on a card or on its line under the row. */
	#detailElement(row: Row['key'], c: string) {
		return (
			this.#host
				.grid()
				?.querySelector(
					`:scope > tbody > .au-detail[data-row="${CSS.escape(String(row))}"] > td > .details > [data-key="${CSS.escape(c)}"] > .detail-value`
				) ?? undefined
		);
	}
	#cellElement(row: Row, c: ColumnKey) {
		return this.#host
			.grid()
			?.querySelector(
				`:scope > tbody > .au-row[data-row="${CSS.escape(String(row.key))}"] > .au-td[data-key="${CSS.escape(c)}"]`
			);
	}
	/** Tells whether a cell opens in the row below: as it is drawn, since a text opens only while it is cut. */
	opensAt(row: Row, c: ColumnKey): boolean {
		const cell = this.#cellElement(row, c);
		if (!cell) return this.#host.cells.isComplex(row.cells[c], c);
		return [...cell.querySelectorAll(`.au-expand, ${SHOWN_ARROW}`)].some(
			(b) => b.closest('.au-td') === cell
		);
	}

	/** Opens a cell in the row below or closes it; one whose text is being changed there closes once written. */
	toggle(row: Row, c: ColumnKey) {
		if (this.open?.edit.below && this.open.at === row.key)
			this.#closing = row.key;
		else this.#host.cells.toggle(row, c);
	}

	/** Opens or closes a cell by its button; the second click of a double-click leaves it as the first did. */
	pressToggle(e: MouseEvent, row: Row, c: ColumnKey) {
		if (!this.clicks.again(e)) this.toggle(row, c);
	}

	/**
	 * Opens the text a click landed on, where the click has nothing else to do: nothing can be changed
	 * there, or it is a list.
	 */
	openByClick(e: MouseEvent) {
		const { selection: sel } = this.#host;
		if (sel.on || !this.clicks.single(e) || this.clicks.again(e)) return;
		if (hasOwnClick(e.target)) return;
		const at = sel.cellOf(e.target as Element);
		if (!at?.cell.querySelector(SHOWN_ARROW)) return;
		const isText = typeof at.row.cells[at.column] === 'string';
		if (isText && this.able) return;
		if (this.opensAt(at.row, at.column)) this.toggle(at.row, at.column);
	}

	/** Runs a change to the table, and says what went wrong under it. */
	run(made: Promise<string | undefined>) {
		this.problem = undefined;
		inBackground(made.then((problem) => void (this.problem = problem)));
	}

	/** Holds the field for a column's name in the file, which its heading shows (ColumnModel.naming says whose). */
	#naming = $state.raw<Naming>();
	/** Holds a name on its way to the file, until the table shows a column the text didn't have before it (`had`). */
	#named = $state.raw<{
		naming: Naming;
		had: readonly string[];
		how?: FieldClose;
	}>();

	#name(naming: Naming | undefined) {
		const { columns: cm } = this.#host;
		this.#naming = naming;
		cm.naming = naming && {
			column: naming.column,
			after: naming.after,
			cards: cm.cards
		};
		if (naming) this.problem = undefined;
		else this.#named = undefined;
	}

	/** Tells whether the table still has the column being renamed, unless this rename is what took its old name. */
	#hasNamed() {
		const naming = this.#naming;
		return (
			!naming
			|| !!this.#named
			|| naming.after !== undefined
			|| !this.columns
			|| this.columns.includes(naming.column)
		);
	}

	/** Gives the field column `c`'s heading shows as while its name in the file is typed. */
	namingIn = (c: ColumnKey): RowEdit | undefined =>
		this.#naming?.column === c ? this.#naming.edit : undefined;

	/**
	 * Shows an empty column after `after`, its name typed in its heading: the file gets it with its name, and
	 * without one it goes again.
	 */
	nameNewColumn(
		after: ColumnKey,
		/** Holds the editing of the text the menu was opened on. */
		edit: ValueEditing,
		/** Names the row the menu was opened on, whose cell is filled next. */
		row?: Row['key']
	) {
		const path = this.#host.path();
		this.#typeName(edit, { column: NEW_COLUMN, after, row }, '', (to) =>
			edit.addColumn(path, to, after)
		);
	}

	/** Has a column's name in the file typed in its heading. */
	renameColumn(column: ColumnKey, edit: ValueEditing) {
		const path = this.#host.path();
		// An option's label alone: the heading of any other column follows its name.
		const label = this.#host.columns.resolveColumnOptions(column)?.label;
		this.#typeName(
			edit,
			{ column },
			column,
			// Emptied, the column keeps the name it has.
			(to) =>
				to ? edit.renameColumn(path, column, to) : Promise.resolve(undefined),
			label === undefined
				? undefined
				: t('table.renameColumnLabeled', { label })
		);
	}

	#typeName(
		edit: ValueEditing,
		of: Omit<Naming, 'edit'>,
		value: string,
		write: RowEdit['save'],
		hint?: string
	) {
		const { path, reveal } = this.#host;
		const at = path();
		const naming: Naming = {
			...of,
			edit: {
				column: of.column,
				value,
				label: t('formula.nameLabel'),
				heading: true,
				hint,
				now: () => edit.now(at),
				opened: (finish) => edit.opened(finish),
				save: async (to) => {
					if (to) this.#named = { naming, had: this.columns ?? [] };
					const problem = await write(to);
					if (problem !== undefined) this.#named = undefined;
					return problem;
				}
			}
		};
		this.#name(naming);
		inBackground(tick().then(() => reveal(of.column)));
	}

	/** Closes the field for a column's name; one on its way to the file stays until the table has it (#showNamed). */
	closeNaming = (how: FieldClose) => {
		const naming = this.#naming;
		if (this.#named?.naming === naming) {
			if (this.#named) this.#named.how = how;
			return;
		}
		this.#name(undefined);
		if (naming && how !== 'away')
			inBackground(
				tick().then(() => this.#toHeading(naming.after ?? naming.column))
			);
	};

	/** Puts the keyboard on a column's heading, or on the table where it shows none, as on cards. */
	#toHeading(c: ColumnKey) {
		const heading = this.#host
			.grid()
			?.querySelector<HTMLElement>(
				`:scope > thead th[data-key="${CSS.escape(c)}"] .au-th-sort`
			);
		if (heading) takeFocus(heading, { preventScroll: true });
		else this.#host.selection.focus();
	}

	/**
	 * Takes the field away once the table has the column by its name, or Edit is off. The keyboard goes on in a new one's
	 * cell, and to a renamed one's heading, unless a click took it elsewhere.
	 */
	#showNamed() {
		const named = this.#named;
		const { columns: cm, settings } = this.#host;
		if (this.#naming && !settings.edit) untrack(() => this.#name(undefined));
		if (!named) return;
		const name = this.columns?.find((n) => !named.had.includes(n));
		if (name === undefined) return;
		const c = columnKey(name);
		if (!cm.allColumns.includes(c)) return;
		const { after, row, edit } = named.naming;
		untrack(() => {
			this.#name(undefined);
			if (after !== undefined) cm.keepAfter(c, after);
			if ((named.how ?? edit.saving?.how) === 'away') return;
			inBackground(
				tick().then(() => {
					if (after === undefined || !this.#fill(c, row)) this.#toHeading(c);
				})
			);
		});
	}

	/** Opens the field of a new column's cell in row `key`, else in the first row on the screen; tells whether it did. */
	#fill(c: ColumnKey, key: Row['key'] | undefined): boolean {
		const { selection: sel, navRows } = this.#host;
		const at = key === undefined ? this.#firstOnScreen() : String(key);
		const row = navRows().find((r) => String(r.key) === at);
		if (!row) return false;
		sel.focus();
		sel.moveToCell(row.key, c);
		return this.change(row, c);
	}

	/** Finds the first row that shows whole under the headings. */
	#firstOnScreen(): string | undefined {
		const grid = this.#host.grid();
		if (!grid) return undefined;
		const top = Math.max(
			0,
			grid.querySelector(':scope > thead th')?.getBoundingClientRect().bottom
				?? 0
		);
		const rows = [
			...grid.querySelectorAll<HTMLElement>(':scope > tbody > .au-row')
		];
		// A row's edge may lie a fraction of a pixel under the heading's.
		return (
			rows.find((r) => r.getBoundingClientRect().top >= top - 1) ?? rows[0]
		)?.dataset.row;
	}

	/** Asks under the table for the new item's value in the first column: a row of nothing is no row. */
	askItem = () => {
		const { settings, columns: cm } = this.#host;
		const path = this.#host.path();
		const edit = settings.edit?.started();
		const first = this.newItemIn;
		if (!edit || first === undefined) return;
		const label = t('table.newItemValue', {
			column: cm.labelOf(columnKey(first))
		});
		const c = columnKey(first);
		// As its column writes one, typed as the reader does: which row it will be doesn't matter to that.
		const { typed, raw } = likeColumn(settings, {
			path: [...path, 0, first],
			key: first,
			options: cm.columnOptions.get(c),
			label
		});
		const add = (value: string) =>
			saveTyped(typed, value, (to) => edit.addItem(path, first, to));
		const save = (value: string) => {
			const key = cm.rows.length;
			return add(value).then((problem) => {
				if (problem === undefined && this.#host.ownRows())
					this.#added = { key, c };
				return problem;
			});
		};
		this.problem = undefined;
		this.asking = {
			column: first,
			value: '',
			label,
			save,
			now: () => edit.now(path),
			opened: (finish) => edit.opened(finish),
			live: liveWrites(edit, (value: string) => add(value)),
			raw
		};
	};

	/** Holds the item just added, until its row shows: the last of the file's, by its first column. */
	#added = $state.raw<{ key: number; c: ColumnKey }>();

	/** Brings the item just added into view, wherever it is sorted to, and goes on in its next cell. */
	#showAdded() {
		const added = this.#added;
		const { columns: cm, selection: sel, keepShown } = this.#host;
		if (!added || cm.rows.length <= added.key) return;
		untrack(() => {
			this.#added = undefined;
			keepShown(added.key);
		});
		inBackground(
			tick().then(() => {
				sel.focus();
				sel.moveToCell(added.key, added.c);
				this.#lookAround(added.key, added.c);
				this.#changeBeside(1);
			})
		);
	}

	/**
	 * Opens the first cell of a table just written in a markdown field (ValueEditing.landing), once: the
	 * table takes the keyboard where the field had it.
	 */
	#land() {
		const { settings: s, columns: cm, navRows, path } = this.#host;
		const landing = s.edit?.landing;
		const row = navRows()[0];
		const column = cm.columns[0];
		if (!landing || !row || column === undefined) return;
		if (!samePath(landing, path())) return;
		untrack(() => {
			s.edit?.landed();
			this.change(row, column);
		});
	}

	/** Describes a cell's value, for a change of it. */
	#shown(row: Row, c: ColumnKey): ShownValue {
		const { columns: cm, cells } = this.#host;
		return {
			path: cells.cellPath(row, c),
			value: cm.heldIn(row, c),
			key: c,
			parent: row.cells,
			options: cm.columnOptions.get(c),
			label: cm.labelOf(c),
			why: cells.readonlyTitle(row, c)
		};
	}

	/**
	 * Flips a cell or opens its field, and tells whether it did; says at `el`, the element pressed, why it
	 * can't be changed. The keyboard's cell goes there, for the arrows to go on from once the field closes.
	 * A long text opens in the row below, the field in its place, starting from what the reader picked in `el`.
	 */
	change(row: Row, c: ColumnKey, el?: Element): boolean {
		const { settings: s, cells, selection: sel } = this.#host;
		if (!this.able) return false;
		const change = changeOf(s, this.#shown(row, c));
		if ('refused' in change) {
			if (el) sayAt(el, change.refused);
			return false;
		}
		const goOn = (go: (row: Row) => void) => {
			if (!s.edit?.typing) {
				go(row);
				return;
			}
			// Where the cell is once the open field's text is written, which may add rows above it.
			const from = s.edit.started();
			const path = cells.cellPath(row, c);
			whenFree(s.edit, () => {
				const at = from.now(path);
				const key = at && this.#rowAt(at, c);
				const now = this.#host.navRows().find((r) => r.key === key);
				if (now) go(now);
			});
		};
		if ('flip' in change) {
			goOn((now) => {
				sel.moveToCell(now.key, c);
				this.run(change.flip());
			});
			return true;
		}
		// Read before anything moves the focus or draws the cell again.
		const select = pickedRange(el, change.written);
		const inNumbers = showsNumbers(el);
		goOn((now) => this.#openField(now, c, change, select, inNumbers));
		return true;
	}

	/** Opens a cell's field: over it, in the row below it, or in its place on a card. */
	#openField(
		row: Row,
		c: ColumnKey,
		change: Extract<Change, { written: string }>,
		select: [number, number] | undefined,
		inNumbers: boolean
	) {
		const { columns: cm, cells, selection: sel } = this.#host;
		const { written } = change;
		this.#lookAround(row.key, c);
		sel.moveToCell(row.key, c);
		if (cm.isClosedDetail(c)) cells.openDetail(row.key, c, true);
		const place = cm.isDetail(c)
			? placeAmong(this.#detailElement(row.key, c), written)
			: (text: boolean) => {
					// A field over the cell holds no line break, nor a text its cell cuts.
					const below =
						/[\r\n]/.test(written)
						|| cells.cellOpen(row, c)
						|| (written.length >= LONG_TEXT && this.opensAt(row, c));
					if (!text || !below)
						return { over: true, ...(inNumbers && { select }) };
					const was = cells.expanded.get(row.key);
					if (was !== c) this.#openedToEdit = { row: row.key, was };
					cells.expanded.set(row.key, c);
					return { below: true, select };
				};
		this.open = { at: row.key, edit: change.field(c, place) };
	}

	#lookAround(row: Row['key'], c: ColumnKey) {
		const { cells, navRows } = this.#host;
		const rows = navRows();
		const place = rows.findIndex((r) => r.key === row);
		const at = (i: number) => rows[i] && cells.cellPath(rows[i], c);
		this.#around = {
			own: at(place),
			up: at(place - 1),
			down: at(place + 1),
			place
		};
	}

	/** Finds the row whose cell in column `c` the text holds at `at` now; undefined where the table shows none. */
	#rowAt(at: Path, c: ColumnKey): Row['key'] | undefined {
		const { path, navRows, ownRows, cells } = this.#host;
		// A group's rows are numbered in the group: their cells say where they are.
		if (!ownRows())
			return navRows().find((r) => samePath(cells.cellPath(r, c), at))?.key;
		const [n, row] = [path().length, at[path().length]];
		return samePath(at.slice(0, n), path())
			&& navRows().some((r) => r.key === row)
			? row
			: undefined;
	}

	/** Takes the open field to its cell's row `to`, or closes it. */
	#move(to: Row['key'] | undefined, edit: RowEdit) {
		const { cells, columns: cm, selection: sel } = this.#host;
		const opened = this.#openedToEdit;
		if (opened) cells.expanded.delete(opened.row);
		if (to === undefined) {
			this.open = this.#openedToEdit = undefined;
			// Its own change took the row out of view: the keys go on from there once it is written.
			const { saving } = edit;
			if (saving && saving.how !== 'away')
				inBackground(
					saving.done.then((problem) => {
						if (problem === undefined && !this.open)
							this.#goOn(columnKey(edit.column), saving.how);
					})
				);
			return;
		}
		this.#lookAround(to, columnKey(edit.column));
		if (opened) opened.row = to;
		this.open = { at: to, edit };
		const c = columnKey(edit.column);
		if (edit.below) cells.expanded.set(to, c);
		if (cm.isClosedDetail(c)) cells.openDetail(to, c, true);
		sel.moveToCell(to, c);
	}

	/**
	 * Closes a cell's field, and goes where its keys asked: back to the table, its keyboard's cell on
	 * the one edited, a row down or up from it, or into the next or previous cell's field.
	 */
	close = (how: FieldClose) => {
		const { cells, selection: sel } = this.#host;
		const was = this.open;
		this.open = undefined;
		const opened = this.#openedToEdit;
		this.#openedToEdit = undefined;
		if (this.#closing !== undefined) cells.expanded.delete(this.#closing);
		this.#closing = undefined;
		// Left by a click elsewhere, the row stays open: closing it would move the rows from under the pointer.
		if (how === 'away') return;
		if (opened?.was !== undefined) cells.expanded.set(opened.row, opened.was);
		else if (opened) cells.expanded.delete(opened.row);
		sel.focus();
		// A card's value has the keyboard itself, where it has a button.
		if (how === 'stay' && was?.edit.among)
			inBackground(
				tick().then(() => {
					const value = this.#detailElement(
						was.at,
						was.edit.column
					)?.querySelector<HTMLElement>('.au-change');
					if (value) takeFocus(value, { preventScroll: true });
				})
			);
		if (was) this.#goOn(columnKey(was.edit.column), how);
	};

	/** Goes on for the table this one is drawn in place of, where it left a field on one of these rows. */
	#takeOver(edit: ValueEditing) {
		const left = goingOn.get(edit);
		if (!left || this.open) return;
		const { around, c, how, at } = left;
		const mine = [around?.own, around?.down, around?.up].some(
			(cell) => cell && this.#rowAt(cell, c) !== undefined
		);
		if (!mine) return;
		goingOn.delete(edit);
		if (performance.now() - at > GOES_ON_WITHIN) return;
		this.#around = around;
		this.#host.selection.focus();
		this.#goOn(c, how);
	}

	/**
	 * Goes where the keys that closed the field asked, among the rows as they were when it opened. A row no
	 * longer shown leaves the keyboard on the one in its place, and opens no other's field.
	 */
	#goOn(c: ColumnKey, how: FieldClose) {
		const { selection: sel, navRows } = this.#host;
		const rows = navRows();
		const { own, up, down, place = 0 } = this.#around ?? {};
		const row = own && this.#rowAt(own, c);
		const gone = row === undefined;
		if (gone) sel.focus();
		if (gone || how === 'down' || how === 'up') {
			const beside = how === 'up' || how === 'previous' ? up : down;
			const inPlace = rows[Math.min(place, rows.length - 1)]?.key;
			const to = (beside && this.#rowAt(beside, c)) ?? row ?? inPlace;
			if (to !== undefined) sel.moveToCell(to, c);
		} else if (how === 'next' || how === 'previous')
			this.#changeBeside(how === 'next' ? 1 : -1);
	}

	/**
	 * Opens the field of the next cell that opens one after the keyboard's cell (`delta` 1), or before
	 * it (-1), going on into the row after or before. Looks no further than that row: a table whose
	 * cells can't be changed would otherwise be read whole for nothing.
	 */
	#changeBeside(delta: 1 | -1) {
		const { settings: s, columns: cm, selection: sel } = this.#host;
		const { columns } = cm;
		const rows = this.#host.navRows();
		let r = rows.findIndex((row) => row.key === sel.active);
		let c =
			sel.activeColumn === undefined ? -1 : columns.indexOf(sel.activeColumn);
		if (r < 0 || !columns.length) return;
		let crossed = false;
		for (let left = 2 * columns.length; left > 0; left--) {
			c += delta;
			if (c >= columns.length || c < 0) {
				// The first row on is the one that was beside it as the field opened.
				const beside = delta > 0 ? this.#around?.down : this.#around?.up;
				const next =
					beside && this.#rowAt(beside, columnKey(String(beside.at(-1))));
				const at = rows.findIndex((row) => row.key === next);
				r = crossed || at < 0 ? r + delta : at;
				crossed = true;
				c = delta > 0 ? 0 : columns.length - 1;
			}
			const row = rows[r];
			if (!row) return;
			const column = columns[c];
			if (cm.isDetail(column) && !this.detailShown(row, column)) continue;
			if (takesField(s, this.#shown(row, column))) {
				this.change(row, column);
				return;
			}
		}
	}
}
