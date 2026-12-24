/**
 * Gives what an event was on, also inside a shadow root the viewer sits in: a listener outside the root, as
 * one on the window, sees `target` as the root's host. Asked while the event is handled; after that, its
 * path is empty and `target` is all there is.
 */
export const eventTarget = (e: Event): EventTarget | null =>
	e.composedPath()[0] ?? e.target;

/** Matches what takes typed text, or picks by it; a checkbox takes only Space. */
const TYPED_IN =
	'input:not([type=checkbox], [type=radio], [type=button]), textarea, select, [role=textbox]';

/** Tells whether `el` takes typed text: a field, a list to pick from, an editor's text, a locked one's too. */
export const takesTyping = (el: EventTarget | null | undefined): boolean =>
	el instanceof HTMLElement && (el.isContentEditable || el.matches(TYPED_IN));

/** Tells whether a key pressed is typing (see takesTyping). */
export const typingIn = (e: Event): boolean => takesTyping(eventTarget(e));
