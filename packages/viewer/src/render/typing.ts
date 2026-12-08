/** Tells whether a key pressed in `target` is typing: a field, a list to pick from, editable text. */
export const typingIn = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement
	&& (target.isContentEditable || target.matches('input, textarea, select'));
