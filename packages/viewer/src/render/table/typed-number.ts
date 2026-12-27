// Keeps a number typed over a table's cells from running menu commands. A digit alone opens the menu of
// the column at that place (1 to 9). In a number, each digit would open another, and Enter would choose
// from the last: `16.50` moved a column to the left edge.

import { composing } from '../typing';

/** Limits how long after a key the next one still belongs to the same number. */
const PAUSE_MS = 1000;

const PART = /^[\d.,-]$/;

export class TypedNumber {
	/** Holds the last key that may be part of a number, and whether it surely is: a second one, or no menu's digit. */
	#last: { at: number; sure: boolean } | undefined;
	/** Tells whether a menu a digit opened shows, and closes it, or keeps it from opening. */
	readonly #menu: { shown: () => boolean; close: () => void };

	constructor(menu: { shown: () => boolean; close: () => void }) {
		this.#menu = menu;
	}

	/**
	 * Reads a key pressed on the table (`onTable`) or in the menu a digit opened. Returns whether it is
	 * the number's, and so nobody else's.
	 */
	key(e: KeyboardEvent, onTable: boolean): boolean {
		// A modifier pressed on its own is no key of its own yet, and an input method's keys are its own.
		if (composing(e) || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))
			return false;
		const last = this.#last;
		const on = !!last && e.timeStamp - last.at < PAUSE_MS;
		const held = e.ctrlKey || e.altKey || e.metaKey;
		if (!held && PART.test(e.key)) {
			const more = this.#menu.shown() || on;
			this.#last = {
				at: e.timeStamp,
				// `0.5` and `-5` start with what opens no menu.
				sure: more || (onTable && !/[1-9]/.test(e.key))
			};
			if (more) this.#menu.close();
			return more;
		}
		this.#last = undefined;
		return e.key === 'Enter' && on && last.sure;
	}
}
