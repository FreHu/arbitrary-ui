// Gives the keyboard to what a click or a key opened, unless the page has lost it since: focusing something then
// would take it from the window around the page, and close VS Code's Command Palette.
import { activeElement } from './active-element';
import { takesTyping } from './typing';

/** Ends the wait of what is to get the keyboard once the page has it again. */
let waiting: AbortController | undefined;

/**
 * Focuses `el`, or has it wait until the page has the keyboard again. What asks last gets it, but not from a field
 * the reader comes back to: a search opened from the window around the page. `focus` is how, for an editor that has
 * a way of its own.
 */
export function takeFocus(
	el: HTMLElement,
	options?: FocusOptions,
	focus = () => el.focus(options)
): void {
	waiting?.abort();
	waiting = undefined;
	if (document.hasFocus()) {
		focus();
		return;
	}
	waiting = new AbortController();
	window.addEventListener(
		'focus',
		() => {
			const on = activeElement();
			if (el.isConnected && !(on && takesTyping(on))) focus();
		},
		{ once: true, signal: waiting.signal }
	);
}
