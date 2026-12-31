import { isEmpty } from './guards';

/** Lists what exports write between the items of a list packed into one cell, in the order it is offered. */
const SEPARATORS = [';', ',', '|'];

/** Holds how long an item may be: past it, the text between two separators is prose, not a tag. */
const LONGEST_ITEM = 40;

/**
 * Finds what separates the items packed into a column's cells (`gift;priority`), for a menu to offer
 * splitting them: the first of `;`, `,` and `|` that most of the filled `cells` hold, between short
 * items. Undefined where none is, or a cell is no text. Only an offer: nothing is split unless the
 * `separator` option says so.
 */
export function likelySeparator(cells: readonly unknown[]): string | undefined {
	const texts: string[] = [];
	for (const c of cells) {
		if (isEmpty(c)) continue;
		if (typeof c !== 'string') return undefined;
		texts.push(c);
	}
	return SEPARATORS.find((s) => {
		let holding = 0;
		for (const text of texts) {
			const items = text.split(s).map((item) => item.trim());
			if (items.some((item) => item.length > LONGEST_ITEM)) return false;
			// One item with a separator at its end (`gift;`) is a list written so too.
			if (items.length > 1 && items[0]) holding++;
		}
		return holding * 2 > texts.length;
	});
}
