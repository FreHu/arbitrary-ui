import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
import { untrack } from 'svelte';
import type { ColumnModel } from './column-model.svelte';
import { estimateWidth, MIN_COLUMN_WIDTH } from './column-window';
import { WindowedColumns } from './column-window.svelte';
import { followPointer } from '../drag';

/**
 * Sizes a table's columns: as dragged, else as the options set them, else to their content. A wide
 * table renders a window of its columns (column-window.ts) and keeps here how wide each one was.
 */
export class ColumnWidths {
	#cm: ColumnModel;
	#windowed: () => boolean;

	/** Tracks where a wide table is scrolled to sideways and how wide its rendered columns were. */
	readonly windowing = new WindowedColumns();
	/** Holds the column whose edge is being dragged. */
	resizing = $state<ColumnKey>();
	/** Holds the width the dragged column has reached, until the drag ends and sets it as the reader's choice. */
	#dragged = $state<number>();
	/** Holds estimated widths by column, for columns not yet measured; only spacers use them. */
	// A cache, not state: nothing should re-run when it fills.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#estimated = new Map<string, number>();

	/** Takes the table's columns, and whether it renders only a window of them. */
	constructor(cm: ColumnModel, windowed: () => boolean) {
		this.#cm = cm;
		this.#windowed = windowed;
	}

	/** Gives a column's width in px: dragged to, else as the options set it; unset sizes to the content. */
	sized(c: ColumnKey): number | undefined {
		if (c === this.resizing && this.#dragged !== undefined)
			return this.#dragged;
		return this.#cm.columnOptions.get(c)?.width;
	}

	/** Gives a column's CSS width as sized (`sized`); unset sizes to the content. */
	widthOf(c: ColumnKey): string | undefined {
		const w = this.sized(c);
		return w === undefined ? undefined : `${w}px`;
	}

	/**
	 * Gives a heading's CSS minimum width: the width it was sized to, since a width alone lets the table
	 * squeeze it to fit the box. In a wide table, a rendered heading keeps its measured width.
	 */
	minWidth(c: ColumnKey): string | undefined {
		const w =
			this.sized(c)
			?? (this.#windowed() ? this.windowing.widths.get(c) : undefined);
		return w === undefined ? undefined : `${w}px`;
	}

	/** Gives the width of the column at `i`: as sized, else as measured once rendered, estimated before. */
	columnWidth(i: number): number {
		const cm = this.#cm;
		const c = cm.columns[i];
		const measured = this.sized(c) ?? this.windowing.widths.get(c);
		if (measured !== undefined) return measured;
		let w = this.#estimated.get(c);
		if (w === undefined) {
			// The first rows, not the first that fill the column: a column takes its width from the rows
			// on show, and is measured once drawn.
			const sample = untrack(() => cm.rows.slice(0, 50)).map((r) => r.cells[c]);
			this.#estimated.set(c, (w = estimateWidth(cm.headers[i], sample)));
		}
		return w;
	}

	/** Lets the column follow the pointer from the width it had when the drag on its edge began. */
	startResize(e: PointerEvent, c: ColumnKey) {
		if (e.button !== 0) return;
		e.preventDefault();
		const th = (e.currentTarget as HTMLElement).parentElement!;
		const from = th.getBoundingClientRect().width;
		// A column pinned at the end has its handle on its left side: dragging left widens it.
		const dir = this.#cm.pinSide(c) === 'end' ? -1 : 1;
		followPointer(
			e,
			(dx) =>
				(this.#dragged = Math.max(
					MIN_COLUMN_WIDTH,
					Math.round(from + dir * dx)
				)),
			() => {
				// One choice per drag, not one per pointer move: each makes the options anew.
				if (this.#dragged !== undefined)
					this.#cm.setColumnOption(c, 'width', this.#dragged);
				this.#dragged = undefined;
				this.resizing = undefined;
			}
		);
		this.resizing = c;
	}

	/** Sizes the column to its content again: a double-click on its edge. */
	reset(c: ColumnKey) {
		this.#cm.setColumnOption(c, 'width', null);
	}
}
