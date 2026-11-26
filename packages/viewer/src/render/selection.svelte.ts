import { tick } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { inBackground } from './in-background';
import { clampIndex } from './clamp';
import type { ColumnKey, Row, RowKey } from '@arbitrary-ui/core/infer/shape';
import { toggleIn, type JumpKey } from './table-view';

/** Describes what a table hands its selection: its rows and paging, and the element holding the rows. */
export interface SelectionHost {
	/** Lists rows in screen order over all pages; in a pivot tree, the visible leaves. */
	rows: () => Row[];
	/** Finds a row's line among all pages' lines, for paging to it. */
	lineOf: (key: RowKey) => number | undefined;
	pageSize: () => number;
	goToPage: (page: number) => void;
	box: () => HTMLElement | undefined;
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
	#anchor: RowKey | undefined;
	#host: SelectionHost;

	readonly #index = $derived(positions(this.#rowsNow()));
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
		this.#host.box()?.focus({ preventScroll: true });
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
	 * clicked to it, in `order` (the columns as shown), in place of the columns picked before.
	 */
	pickColumn(e: MouseEvent, column: ColumnKey, order: readonly ColumnKey[]) {
		const from = this.#columnAnchor && order.indexOf(this.#columnAnchor);
		if (e.shiftKey && from !== undefined && from >= 0) {
			const to = order.indexOf(column);
			this.columns.clear();
			for (const c of order.slice(Math.min(from, to), Math.max(from, to) + 1))
				this.columns.add(c);
		} else {
			toggleIn(this.columns, column);
			this.#columnAnchor = column;
		}
		showPicked(e, this.columns.has(column));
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

	/** Makes row `i` active: pages to it, scrolls it into view, extends the range on shift. */
	#moveTo(i: number, extend: boolean) {
		const rows = this.#rowsNow();
		const r = rows[clampIndex(i, rows.length)];
		if (!r) return;
		this.active = r.key;
		if (extend) this.#selectRange(this.#anchor ?? r.key, r.key);
		else this.#anchor = r.key;
		this.#host.goToPage(
			Math.floor((this.#host.lineOf(r.key) ?? 0) / this.#host.pageSize())
		);
		inBackground(
			tick().then(() =>
				this.#host
					.box()
					?.querySelector(`[data-row="${CSS.escape(String(r.key))}"]`)
					?.scrollIntoView({ block: 'nearest' })
			)
		);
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
		if (!this.on) return;
		if ((e.target as Element).closest('a, button, input, select')) return;
		this.#pick(e, row);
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
	 * Moves and selects by key: arrows, page keys, Space, Ctrl+A, Escape. Returns whether it handled
	 * the key; the table's own keys (opening a cell, copying, searching) are the caller's.
	 */
	handleKey(e: KeyboardEvent): boolean {
		// On a focused button inside a cell, Space presses the button.
		const onControl = e.target !== this.#host.box();
		const i = this.#activeIndex();
		switch (e.key) {
			case 'ArrowDown':
				this.#moveTo(i + 1, e.shiftKey);
				return true;
			case 'ArrowUp':
				this.#moveTo(i < 0 ? 0 : i - 1, e.shiftKey);
				return true;
			case 'PageDown':
			case 'PageUp':
			case 'Home':
			case 'End':
				this.jump(e.key, e.shiftKey);
				return true;
			case ' ':
				if (onControl || !this.activeRow) return false;
				this.#toggle(this.activeRow.key);
				return true;
			case 'Escape':
				if (this.selected.size || this.columns.size) this.clear();
				else this.setOn(false);
				return true;
			case 'a':
				if (!(e.ctrlKey || e.metaKey)) return false;
				this.selectAll();
				return true;
		}
		return false;
	}
}
