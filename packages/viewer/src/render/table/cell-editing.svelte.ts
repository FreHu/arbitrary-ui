// Changes a table's cells in place: over the cell, in the row below it, on its card. Holds the open field and
// what only a table has around it: the row opened for a long text, the keyboard's cell going along, and the
// rows and columns changed from its menus.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { showsNothing } from '@arbitrary-ui/core/infer/guards';
import {
	columnKey,
	isPrimitive,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { tick, untrack } from 'svelte';
import {
	samePath,
	type NotInPlace,
	type RenderSettings,
	type ValueEditing
} from '../context';
import { followValue, HOLDERS, placeAmong } from '../field-edits.svelte';
import { inBackground } from '../in-background';
import { sayAt } from '../tooltip.svelte.ts';
import { whenFree } from '../when-free';
import {
	changeOf,
	refusalOf,
	takesField,
	typedInColumn,
	type Change,
	type ShownValue
} from '../value-field';
import type { ColumnModel } from './column-model.svelte';
import { Clicks, hasOwnClick, SHOWN_ARROW } from './clicks';
import { pickedRange } from './picked-range';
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
	/** Tells whether the rows are the text's: not a pivot's, nor those of a table split into rows. */
	ownRows: () => boolean;
	/** Says why the table's values aren't changed one by one in the text (notInPlace). */
	elsewhere: NotInPlace | undefined;
}

export class CellEditing {
	readonly #host: CellEditingHost;
	readonly clicks = new Clicks();

	/** Holds a row's cell turned into a field: a value being changed, or a host's command (a file renamed in place). */
	open = $state<{ at: Row['key']; edit: RowEdit }>();
	/** Holds the field under the table that asks for a name or a first value. */
	asking = $state<RowEdit>();
	/** Holds what went wrong with the last change to the table's rows or columns. */
	problem = $state<string>();

	/**
	 * Remembers the rows around the open field's as it opened, and its place among them: a change may move its row, or
	 * take it out of view, and the keys go on to the row the reader saw there.
	 */
	#around: { up?: Row['key']; down?: Row['key']; place: number } | undefined;
	/** Remembers a row opened only to change its text, and the cell it had open before. */
	#openedToEdit: { row: Row['key']; was: ColumnKey | undefined } | undefined;
	/** Marks the row whose open text, still being written, closes once it is. */
	#closing: Row['key'] | undefined;

	/** Tells whether the cells are the text's values, each in a place of its own there. */
	readonly #ofText = $derived.by(() => {
		const { elsewhere, ownRows } = this.#host;
		return ownRows() && (elsewhere === undefined || elsewhere === 'elsewhere');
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

	constructor(host: CellEditingHost) {
		this.#host = host;
		$effect(() => this.#land());
		followValue(
			() => this.open,
			(to) => this.#rowAt(to),
			(to, edit) => this.#move(to, edit),
			host.grid
		);
		// So does the field under the table: another table may show here now.
		followValue(
			() => this.asking && { at: true, edit: this.asking },
			(to) => samePath(to, host.path()) || undefined,
			() => (this.asking = undefined),
			host.grid
		);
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
				`:scope > tbody > .au-row[data-row="${CSS.escape(String(row.key))}"] > td[data-key="${CSS.escape(c)}"]`
			);
	}
	/** Tells whether a cell opens in the row below: as it is drawn, since a text opens only while it is cut. */
	opensAt(row: Row, c: ColumnKey): boolean {
		const cell = this.#cellElement(row, c);
		if (!cell) return this.#host.cells.isComplex(row.cells[c], c);
		return [...cell.querySelectorAll(`.au-expand, ${SHOWN_ARROW}`)].some(
			(b) => b.closest('td') === cell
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

	/** Asks under the table for a new column's name, or a column's new one. */
	askName(
		what: 'addColumn' | 'renameColumn',
		column: ColumnKey,
		/** Holds the editing of the text the menu was opened on. */
		edit: ValueEditing
	) {
		const path = this.#host.path();
		const named = { column: this.#host.columns.labelOf(column) };
		if (what === 'addColumn')
			this.#ask(edit, t('table.addColumnAfterField', named), column, '', (to) =>
				edit.addColumn(path, to, column)
			);
		else {
			const label = t('table.renameColumnField', named);
			this.#ask(edit, label, column, column, (to) =>
				edit.renameColumn(path, column, to)
			);
		}
	}

	/** Asks under the table for the new item's value in the first column: a row of nothing is no row. */
	askItem = () => {
		const { settings, columns: cm } = this.#host;
		const path = this.#host.path();
		const edit = settings.edit?.started();
		const first = this.columns?.[0];
		if (!edit || first === undefined) return;
		const label = t('table.newItemValue', {
			column: cm.labelOf(columnKey(first))
		});
		const c = columnKey(first);
		// As its column writes one, typed as the reader does: which row it will be doesn't matter to that.
		const typed = typedInColumn(settings, {
			path: [...path, 0, first],
			key: first,
			options: cm.columnOptions.get(c),
			label
		});
		this.#ask(edit, label, first, '', (value) =>
			edit.addRow(path, { [first]: typed?.written(value) ?? value })
		);
	};

	/** Opens the field under the table, which goes when another table shows here (constructor). */
	#ask(
		edit: ValueEditing,
		label: string,
		column: string,
		value: string,
		save: RowEdit['save']
	) {
		const path = this.#host.path();
		this.problem = undefined;
		this.asking = {
			column,
			value,
			label,
			save,
			now: () => edit.now(path),
			opened: (finish) => edit.opened(finish)
		};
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
				const key = at && this.#rowAt(at);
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
		goOn((now) => this.#openField(now, c, change, select));
		return true;
	}

	/** Opens a cell's field: over it, in the row below it, or in its place on a card. */
	#openField(
		row: Row,
		c: ColumnKey,
		change: Extract<Change, { written: string }>,
		select: [number, number] | undefined
	) {
		const { columns: cm, cells, selection: sel } = this.#host;
		const { written } = change;
		this.#lookAround(row.key);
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
					if (!text || !below) return { over: true };
					const was = cells.expanded.get(row.key);
					if (was !== c) this.#openedToEdit = { row: row.key, was };
					cells.expanded.set(row.key, c);
					return { below: true, select };
				};
		this.open = { at: row.key, edit: change.field(c, place) };
	}

	#lookAround(row: Row['key']) {
		const rows = this.#host.navRows();
		const place = rows.findIndex((r) => r.key === row);
		this.#around = {
			up: rows[place - 1]?.key,
			down: rows[place + 1]?.key,
			place
		};
	}

	/** Finds the row whose cell the text holds at `at` now; undefined where the table shows none. */
	#rowAt(at: Path): Row['key'] | undefined {
		const { path, navRows } = this.#host;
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
							this.#goOn(undefined, columnKey(edit.column), saving.how);
					})
				);
			return;
		}
		this.#lookAround(to);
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
				tick().then(() =>
					this.#detailElement(was.at, was.edit.column)
						?.querySelector<HTMLElement>('.au-change')
						?.focus({ preventScroll: true })
				)
			);
		if (was) this.#goOn(was.at, columnKey(was.edit.column), how);
	};

	/**
	 * Goes where the keys that closed the field on `row` asked, among the rows as they were when it opened. A row no
	 * longer shown leaves the keyboard on the one in its place, and opens no other's field.
	 */
	#goOn(row: Row['key'] | undefined, c: ColumnKey, how: FieldClose) {
		const { selection: sel, navRows } = this.#host;
		const rows = navRows();
		const shown = (key: Row['key'] | undefined) =>
			key !== undefined && rows.some((r) => r.key === key);
		const { up, down, place = 0 } = this.#around ?? {};
		const gone = !shown(row);
		if (gone) sel.focus();
		if (gone || how === 'down' || how === 'up') {
			const beside = how === 'up' || how === 'previous' ? up : down;
			const inPlace = rows[Math.min(place, rows.length - 1)]?.key;
			const to = [beside, gone ? inPlace : row].find(shown);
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
				const at = rows.findIndex((row) => row.key === beside);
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
