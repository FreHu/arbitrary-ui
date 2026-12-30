import { tick } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { inBackground } from '../in-background';
import { clampIndex } from '../clamp';
import type { ColumnKey, Row, RowKey } from '@arbitrary-ui/core/infer/shape';
import { toggleIn, type JumpKey } from './table-view';
import { plainKey } from '../typing';
import { takeFocus } from '../take-focus';

/** Describes what a table hands its selection: its rows and paging, and the element holding the rows. */
export interface SelectionHost {
	/** Lists rows in screen order over all pages; in a pivot tree, the visible leaves. */
	rows: () => Row[];
	/** Finds a row's line among all pages' lines, for paging to it. */
	lineOf: (key: RowKey) => number | undefined;
	/** Holds how many rows a page or a screen shows: how far PageDown moves. */
	pageSize: () => number;
	/** Brings the line at index `line` into view: its page, or where an unpaged table draws it. */
	showLine: (line: number) => void;
	box: () => HTMLElement | undefined;
	/** Lists a table's columns as shown, for picking them by key and by dragging; tiles have none. */
	columns?: () => readonly ColumnKey[];
	/** Scrolls a column into view: one the arrows moved to. */
	revealColumn?: (column: ColumnKey) => void;
}

/**
 * Finds the data cell under the pointer in `table`: its row's key as written on the row, and its
 * column. A cell of a table nested in one of its cells is that table's, not this one's.
 */
function cellAt(target: EventTarget | null, table: Element | undefined) {
	const td = (target as Element | null)?.closest?.('.au-td[data-key]');
	const tr = td?.closest('tr[data-row]');
	return td && tr && table && td.closest('table') === table
		? {
				row: tr.getAttribute('data-row')!,
				column: td.getAttribute('data-key') as ColumnKey
			}
		: undefined;
}

/**
 * Ticks the clicked checkbox as the pick left it. A Shift run can leave the box as it was, which its
 * own click flipped; cancelling the click doesn't do: the browser puts the box back after the
 * handlers, and after Svelte has drawn the new state, so the box shows the opposite of the pick.
 */
function showPicked(e: MouseEvent, picked: boolean) {
	(e.currentTarget as HTMLInputElement).checked = picked;
}

/** Maps each row to its position on screen; rebuilt when the rows change, never changed in place. */
const positions = (rows: Row[]) => new Map(rows.map((r, i) => [r.key, i]));

/** Maps each row's key as its `data-row` attribute writes it back to the key; rebuilt, as positions is. */
const keysByText = (rows: Row[]) =>
	new Map(rows.map((r) => [String(r.key), r.key]));

/*
 * Runs selection mode: a checkbox column, an active row the keyboard moves (across pages), and a bar
 * that acts on the selection. Keys are row keys, so a selection survives sorting and search;
 * rows no longer present simply drop out.
 */
export class RowSelection {
	on = $state(false);
	readonly selected = new SvelteSet<RowKey>();
	/** Holds the columns picked by their headings' checkboxes: what copying takes from each row. */
	readonly columns = new SvelteSet<ColumnKey>();
	#columnAnchor: ColumnKey | undefined;
	active = $state<RowKey>();
	/** Holds the column of the keyboard's cell in the active row: Left and Right move it. */
	activeColumn = $state<ColumnKey>();
	#anchor: RowKey | undefined;
	#host: SelectionHost;
	/** Holds a drag across cells: the cell it started on, and whether it has left it. */
	#drag: { row: RowKey; column: ColumnKey; moved: boolean } | undefined;
	/** Marks that a drag just ended, so the click its release makes picks nothing. */
	#dragged = false;
	/** Tells whether a drag is picking cells: the table selects no text meanwhile. */
	dragging = $state(false);

	readonly #index = $derived(positions(this.#rowsNow()));
	/** Maps a row's key as a `data-row` attribute writes it back to the key. */
	readonly #keyByText = $derived(keysByText(this.#rowsNow()));
	/** Holds the selected rows, in screen order. */
	readonly rows = $derived(
		this.#rowsNow().filter((r) => this.selected.has(r.key))
	);

	/** Finds the active row, if it is still shown. */
	readonly activeRow = $derived(
		this.active === undefined
			? undefined
			: this.#rowsNow()[this.#index.get(this.active) ?? -1]
	);

	constructor(host: SelectionHost) {
		this.#host = host;
	}

	#rowsNow() {
		return this.#host.rows();
	}

	setOn(on: boolean) {
		this.on = on;
		if (!on) {
			this.clear();
			this.active = this.#anchor = undefined;
		} else inBackground(tick().then(() => this.focus()));
	}

	/** Moves focus back to the rows, so the keys reach them. */
	focus() {
		const box = this.#host.box();
		if (box) takeFocus(box, { preventScroll: true });
	}

	selectAll() {
		for (const r of this.#rowsNow()) this.selected.add(r.key);
	}

	/** Unpicks every row and column. */
	clear() {
		this.selected.clear();
		this.columns.clear();
		this.#columnAnchor = undefined;
	}

	/**
	 * Picks or unpicks a column from its heading's checkbox; with Shift, picks the run from the last one
	 * clicked to it, in place of the columns picked before.
	 */
	pickColumn(e: MouseEvent, column: ColumnKey) {
		if (e.shiftKey && this.#columnAnchor !== undefined)
			this.#pickColumns(this.#columnAnchor, column);
		else {
			toggleIn(this.columns, column);
			this.#columnAnchor = column;
		}
		showPicked(e, this.columns.has(column));
	}

	/** Picks the columns from..to as shown, in place of the columns picked before. */
	#pickColumns(from: ColumnKey, to: ColumnKey) {
		const order = this.#host.columns?.() ?? [];
		const a = order.indexOf(from);
		const b = order.indexOf(to);
		if (a < 0 || b < 0) return;
		this.columns.clear();
		for (const c of order.slice(Math.min(a, b), Math.max(a, b) + 1))
			this.columns.add(c);
	}

	/**
	 * Moves the keyboard's cell `delta` columns on, in the active row; with Shift, picks the columns
	 * from where it started to where it is. Left and Right.
	 */
	stepColumn(delta: number, extend: boolean) {
		const order = this.#host.columns?.() ?? [];
		if (!order.length) return;
		if (this.activeRow === undefined) this.#moveTo(0, false);
		const at =
			this.activeColumn === undefined ? -1 : order.indexOf(this.activeColumn);
		const next = order[clampIndex(at < 0 ? 0 : at + delta, order.length)];
		if (extend) {
			this.#columnAnchor ??= this.activeColumn ?? next;
			this.#pickColumns(this.#columnAnchor, next);
		} else this.#columnAnchor = next;
		this.activeColumn = next;
		this.#host.revealColumn?.(next);
	}

	/**
	 * Notes a press on a cell, where a drag across cells may start; links, buttons and inputs in it do
	 * their own thing. Within the cell, the drag selects its text as usual.
	 */
	startDrag(e: MouseEvent) {
		if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return;
		if ((e.target as Element).closest('a, button, input, select, textarea'))
			return;
		const at = cellAt(e.target, this.#host.box());
		const row = at && this.#keyByText.get(at.row);
		if (!at || row === undefined) return;
		this.#drag = { row, column: at.column, moved: false };
		const end = () => {
			this.#dragged = !!this.#drag?.moved;
			this.#drag = undefined;
			this.dragging = false;
			// The click comes before this listener's next turn; one that never comes clears it here.
			setTimeout(() => (this.#dragged = false));
		};
		addEventListener('mouseup', end, { once: true });
	}

	/**
	 * Picks the rows and columns between the drag's first cell and the one under the pointer, once it
	 * has left the first: the text it selected on the way goes, and no more is selected until it ends.
	 */
	dragOver(e: MouseEvent) {
		const drag = this.#drag;
		const at = drag && cellAt(e.target, this.#host.box());
		const row = at && this.#keyByText.get(at.row);
		if (!drag || !at || row === undefined) return;
		if (!drag.moved && row === drag.row && at.column === drag.column) return;
		if (!drag.moved) {
			getSelection()?.removeAllRanges();
			this.dragging = true;
		}
		drag.moved = true;
		this.#anchor = drag.row;
		this.#selectRange(drag.row, row);
		this.#columnAnchor = drag.column;
		this.#pickColumns(drag.column, at.column);
		this.active = row;
		this.activeColumn = at.column;
	}

	/** Finds the data cell of this table `target` is in, not one of a table inside it: its row, column and element. */
	cellOf(
		target: Element
	): { row: Row; column: ColumnKey; cell: HTMLElement } | undefined {
		const at = cellAt(target, this.#host.box());
		const key = at && this.#keyByText.get(at.row);
		const row =
			key === undefined
				? undefined
				: this.#rowsNow()[this.#index.get(key) ?? -1];
		return row && at
			? { row, column: at.column, cell: target.closest('.au-td')! }
			: undefined;
	}

	/** Selects from..to (by screen order), replacing what was selected. */
	#selectRange(from: RowKey, to: RowKey) {
		const a = this.#index.get(from) ?? 0;
		const b = this.#index.get(to) ?? 0;
		this.selected.clear();
		for (const r of this.#rowsNow().slice(Math.min(a, b), Math.max(a, b) + 1))
			this.selected.add(r.key);
	}

	#toggle(key: RowKey) {
		toggleIn(this.selected, key);
		this.#anchor = key;
	}

	#activeIndex() {
		return this.active === undefined
			? -1
			: (this.#index.get(this.active) ?? -1);
	}

	/** Makes row `i` active: brings its line into view (its page, or the window of an unpaged table), scrolls to it, extends the range on shift. */
	#moveTo(i: number, extend: boolean) {
		const rows = this.#rowsNow();
		const r = rows[clampIndex(i, rows.length)];
		if (!r) return;
		this.active = r.key;
		if (extend) this.#selectRange(this.#anchor ?? r.key, r.key);
		else this.#anchor = r.key;
		this.#host.showLine(this.#host.lineOf(r.key) ?? 0);
		inBackground(
			tick().then(() =>
				this.#host
					.box()
					?.querySelector(`[data-row="${CSS.escape(String(r.key))}"]`)
					?.scrollIntoView({ block: 'nearest' })
			)
		);
	}

	/** Puts the keyboard's cell on `row`'s `column`, brought into view: a cell whose field opened. */
	moveToCell(row: RowKey, column: ColumnKey) {
		const i = this.#index.get(row);
		if (i === undefined) return;
		this.#moveTo(i, false);
		this.activeColumn = this.#columnAnchor = column;
		this.#host.revealColumn?.(column);
	}

	/** Moves the active row `delta` rows on, extending the range with Shift: the tiles step by a line of them. */
	step(delta: number, extend = false) {
		const i = this.#activeIndex();
		this.#moveTo(i < 0 ? 0 : i + delta, extend);
	}

	/** Moves a page or to an end, from the active row: the keys, and the pager's buttons. */
	jump(key: JumpKey, extend = false) {
		const i = this.#activeIndex();
		const size = this.#host.pageSize();
		if (key === 'Home') this.#moveTo(0, extend);
		else if (key === 'End') this.#moveTo(this.#rowsNow().length - 1, extend);
		else this.#moveTo(key === 'PageDown' ? i + size : i - size, extend);
	}

	/** Selects from a click on a row's cells; links, buttons and inputs in it do their own thing. */
	clickRow(e: MouseEvent, row: Row) {
		if (this.#dragged) return;
		// Not selecting items, a click lets go of a block a drag picked, and of the row it ended on,
		// which the table marks as its cursor while it has focus.
		if (!this.on) {
			this.clear();
			this.active = this.#anchor = this.activeColumn = undefined;
			return;
		}
		if ((e.target as Element).closest('a, button, input, select')) return;
		this.#pick(e, row);
		// The keyboard's cell starts where the click was, so Shift+Left and Right pick from there.
		const column = cellAt(e.target, this.#host.box())?.column;
		if (column !== undefined && !e.shiftKey)
			this.activeColumn = this.#columnAnchor = column;
		this.focus();
	}

	/**
	 * Keeps a Shift-click that picks up to a row from also selecting the text on the way, which
	 * the browser would otherwise do, then offer its menu for (Edge's Copy, Search…) over the rows.
	 */
	holdText(e: MouseEvent) {
		if (this.on && e.shiftKey && e.button === 0) e.preventDefault();
	}

	clickCheckbox(e: MouseEvent, row: Row) {
		this.#pick(e, row);
		showPicked(e, this.selected.has(row.key));
	}

	/** Toggles the row, or with shift selects from the anchor to it. */
	#pick(e: MouseEvent, row: Row) {
		this.active = row.key;
		if (e.shiftKey && this.#anchor !== undefined)
			this.#selectRange(this.#anchor, row.key);
		else this.#toggle(row.key);
	}

	/**
	 * Moves the keyboard's cell by key, and with Shift picks the block from where it started, as a
	 * drag across cells does: arrows, page keys, Home and End. In selection mode or not. Returns
	 * whether it handled the key.
	 */
	moveKey(e: KeyboardEvent): boolean {
		if (!plainKey(e)) return false;
		const i = this.#activeIndex();
		switch (e.key) {
			case 'ArrowDown':
				this.#moveTo(i + 1, e.shiftKey);
				return true;
			case 'ArrowUp':
				this.#moveTo(i < 0 ? 0 : i - 1, e.shiftKey);
				return true;
			case 'ArrowLeft':
			case 'ArrowRight': {
				const box = this.#host.box();
				if (!this.#host.columns || !box) return false;
				// Right goes to the next column where columns run left to right.
				const forward =
					(e.key === 'ArrowRight')
					=== (getComputedStyle(box).direction !== 'rtl');
				this.stepColumn(forward ? 1 : -1, e.shiftKey);
				return true;
			}
			case 'PageDown':
			case 'PageUp':
			case 'Home':
			case 'End':
				this.jump(e.key, e.shiftKey);
				return true;
		}
		return false;
	}

	/**
	 * Moves and selects by key in selection mode: what moveKey moves, then Space, Ctrl+A, Escape.
	 * Returns whether it handled the key; the table's own keys (opening a cell, copying, searching)
	 * are the caller's.
	 */
	handleKey(e: KeyboardEvent): boolean {
		if (this.moveKey(e)) return true;
		// Select all, with Caps Lock on too.
		if (e.key === 'a' || e.key === 'A') {
			if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
			this.selectAll();
			return true;
		}
		if (!plainKey(e)) return false;
		// On a focused button inside a cell, Space presses the button.
		const onControl = e.target !== this.#host.box();
		switch (e.key) {
			case ' ':
				if (onControl || !this.activeRow) return false;
				this.#toggle(this.activeRow.key);
				return true;
			case 'Escape':
				if (this.selected.size || this.columns.size) this.clear();
				else this.setOn(false);
				return true;
		}
		return false;
	}
}
