// Maps the keys that move a table's cursor row, or the tiles' cursor tile, to the move.
import type { JumpKey } from './table-view';
import { plainKey } from '../typing';

/** Holds a cursor move: a number of rows or tiles on (back when negative), or to a page or an end. */
export type CursorMove = { step: number } | { jump: JumpKey };

/** Describes how the rows or tiles lie, which says what each key does. */
export interface CursorLayout {
	/** Counts the tiles on a line, Up and Down's step; a table's rows have one. */
	perLine: number;
	/** Tells whether Left and Right step, as along a line of tiles. */
	sideways: boolean;
	/** Tells whether Page Up and Page Down jump a page. */
	pages: boolean;
}

/** Finds the move a key makes, or undefined for a key that moves nothing: one with Alt, Ctrl or Cmd held is the browser's. */
export function cursorMove(
	e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>,
	layout: CursorLayout
): CursorMove | undefined {
	if (!plainKey(e)) return undefined;
	switch (e.key) {
		case 'ArrowDown':
			return { step: layout.perLine };
		case 'ArrowUp':
			return { step: -layout.perLine };
		case 'ArrowLeft':
			return layout.sideways ? { step: -1 } : undefined;
		case 'ArrowRight':
			return layout.sideways ? { step: 1 } : undefined;
		case 'PageDown':
		case 'PageUp':
			return layout.pages ? { jump: e.key } : undefined;
		case 'Home':
		case 'End':
			return { jump: e.key };
	}
	return undefined;
}

/**
 * Moves the cursor as a key held with no modifier says, without picking: tiles read, not picked
 * from. A table's cursor moves by RowSelection.moveKey, which picks a block with Shift. Returns
 * whether the key moved it.
 */
export function browseKey(
	e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
	layout: CursorLayout,
	cursor: {
		step: (delta: number) => void;
		jump: (key: JumpKey) => void;
	}
): boolean {
	if (e.shiftKey) return false;
	const move = cursorMove(e, layout);
	if (!move) return false;
	if ('step' in move) cursor.step(move.step);
	else cursor.jump(move.jump);
	return true;
}
