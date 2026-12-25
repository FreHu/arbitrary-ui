// Takes the keyboard back to where it was in a markdown file once a change has drawn the page anew: to the list that
// was changed, or to the box that was ticked. Without it, it would be at the page's top.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { ValueEditing } from '../context';

/** Names an element of the text, and one of its tasks' boxes, on the text its editing started on. */
interface Place {
	from: ValueEditing;
	at: Path;
	box?: number;
	/** Says the change puts a new element down after `at`: the keyboard goes there. */
	after?: boolean;
}

/** Limits how long (ms) a host may take to show the change: later, the reader is somewhere else. */
const WAITS = 3000;

const places = new WeakMap<ValueEditing, Place & { until: number }>();

/** Remembers where the keyboard is as a change is made. */
export const keepKeyboard = (edit: ValueEditing, place: Place) =>
	void places.set(edit, { ...place, until: Date.now() + WAITS });

/** Forgets it: the reader went somewhere else. */
export const letKeyboardGo = (edit: ValueEditing) => void places.delete(edit);

/**
 * Gives the place to take the keyboard back to in a page just drawn, as it is named there now. None while something
 * has the keyboard. Asked again each time the page is drawn, as a host may show a change twice.
 */
export function keyboardPlace(edit: ValueEditing, node: Node) {
	const place = places.get(edit);
	if (!place) return undefined;
	if (Date.now() > place.until) {
		places.delete(edit);
		return undefined;
	}
	const root = node.getRootNode();
	const has =
		root instanceof Document || root instanceof ShadowRoot
			? root.activeElement
			: undefined;
	if (has && has !== document.body) return undefined;
	const at = place.from.now(place.at);
	return at && { at: place.after ? elementAfter(at) : at, box: place.box };
}

/** Names the element a new one put down after `at` is: in its text, in the block after it, or the file's first. */
export function elementAfter(at: Path): Path {
	const [blocks = 'blocks', block, text, part] = at;
	if (typeof block !== 'number') return [blocks, 0, 'text', 0];
	return text === 'text' && typeof part === 'number'
		? [blocks, block, text, part + 1]
		: [blocks, block + 1, 'text', 0];
}
