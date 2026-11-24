/** Holds the parts of a key press a shortcut is told by. */
export type Press = Pick<
	KeyboardEvent,
	'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
>;

/**
 * Names the one modifier held for a key press: `alt`, `mod` (Ctrl, or ⌘ on a Mac), or `none`.
 * Shift, or two held at once, is no shortcut of the page's: undefined.
 */
export function heldModifier(e: Press): 'alt' | 'mod' | 'none' | undefined {
	if (e.shiftKey) return undefined;
	const mod = e.ctrlKey || e.metaKey;
	if (mod && e.altKey) return undefined;
	if (mod) return 'mod';
	return e.altKey ? 'alt' : 'none';
}

/** Tells whether a key pressed in `target` is typing: a field, a list to pick from, editable text. */
export function typingIn(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLElement
		&& (target.isContentEditable || target.matches('input, textarea, select'))
	);
}
