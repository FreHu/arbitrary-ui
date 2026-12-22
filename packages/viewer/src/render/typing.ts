/** Tells whether a key pressed in `target` is typing: a field, a list to pick from, an editor's text, a locked one's too. */
export const typingIn = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement
	&& (target.isContentEditable
		|| target.matches('input, textarea, select, [role=textbox]'));
