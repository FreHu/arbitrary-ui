// Opens and closes a document's search: where the keyboard goes as it opens, and back to as it closes, and Ctrl+F.
import { tick } from 'svelte';
import { focusedNear, focusLost, keyboardAt } from '../shadow';

/** Holds what of the page the search needs. */
interface Around {
	/** Gives an element that stays while the search opens and closes. */
	box: () => HTMLElement | undefined;
	/** Gives the button that opens it, for the keyboard to go to where it came from nowhere else. */
	opener: () => HTMLElement | undefined;
	/** Tells whether Ctrl+F is this search's: `focused` is what has the keyboard, undefined for nothing. */
	isMine: (box: HTMLElement, focused: Element | undefined) => boolean;
}

export class OpenSearch {
	open = $state(false);
	input = $state<HTMLInputElement>();
	readonly #around: Around;
	/** Remembers where the keyboard was before the search opened. */
	#before: HTMLElement | undefined;

	constructor(around: Around) {
		this.#around = around;
	}

	async show() {
		const box = this.#around.box();
		if (!this.open) this.#before = box && keyboardAt(box);
		this.open = true;
		await tick();
		this.input?.focus();
		this.input?.select();
	}

	async close() {
		this.open = false;
		await tick();
		const box = this.#around.box();
		const before = this.#before;
		// Focus was in the search, gone with it.
		if (!box || focusLost(box))
			(before?.isConnected ? before : this.#around.opener())?.focus({
				preventScroll: true
			});
		this.#before = undefined;
	}

	/** Tells whether a key is Ctrl+F (⌘F) for this search. Again from its box, it is the browser's own find, for the words around the values. */
	asks(e: KeyboardEvent): boolean {
		if (e.key.toLowerCase() !== 'f' || !(e.ctrlKey || e.metaKey)) return false;
		const box = this.#around.box();
		if (e.altKey || e.shiftKey || !box) return false;
		const focused = focusedNear(box);
		if (focused && focused === this.input) return false;
		return this.#around.isMine(
			box,
			focused && focused !== document.body ? focused : undefined
		);
	}
}
