/**
 * Gives what an event was on, also inside a shadow root the viewer sits in: a listener outside the root, as
 * one on the window, sees `target` as the root's host. Asked while the event is handled; after that, its
 * path is empty and `target` is all there is.
 */
export const eventTarget = (e: Event): EventTarget | null =>
	e.composedPath()[0] ?? e.target;

/** Matches what takes typed text, or picks by it: in a select's open list the keyboard is on an option. A checkbox takes only Space. */
const TYPED_IN =
	'input:not([type=checkbox], [type=radio], [type=button]), textarea, select, option, [role=textbox]';

/** Tells whether `el` takes typed text: a field, a list to pick from, an editor's text, a locked one's too. */
export const takesTyping = (el: EventTarget | null | undefined): boolean =>
	el instanceof HTMLElement && (el.isContentEditable || el.matches(TYPED_IN));

/** Tells whether a key pressed is typing (see takesTyping). */
export const typingIn = (e: Event): boolean => takesTyping(eventTarget(e));

/**
 * Tells whether a key belongs to an input method composing a word (Japanese, Chinese, Korean): Enter
 * accepts the word there, Esc drops it, Tab and the arrows move in its list. Safari sends the key that
 * ends a composition with `isComposing` already false, but with 229 for its `keyCode`.
 */
export const composing = (
	e: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>
): boolean => e.isComposing || e.keyCode === 229;

/**
 * Tells whether a key is pressed with no Alt, Ctrl or Cmd held. Held, an arrow is the browser's
 * (Alt+Left goes back), so what moves by arrows takes only a plain one. Shift may be held, as it
 * extends a selection.
 */
export const plainKey = (
	e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>
): boolean => !e.altKey && !e.ctrlKey && !e.metaKey;
