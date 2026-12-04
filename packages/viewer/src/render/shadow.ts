// A host may put the viewer in a shadow root (the <arbitrary-ui> tag), where the page's styles
// don't reach and its document doesn't see in: what the viewer adds to the page goes inside.

/** Finds the shadow root `node` is in, if any. */
export function shadowOf(node: Node): ShadowRoot | undefined {
	const root = node.getRootNode();
	return root instanceof ShadowRoot ? root : undefined;
}

/** Finds the shadow root `node` is in, else the page's document: where to look up its neighbours. */
export const rootOf = (node: Node): Document | ShadowRoot =>
	shadowOf(node) ?? document;

/** Returns the focused element as `node`'s side sees it: from outside a shadow root, it is the root's host. */
export const focusedNear = (node: Node) =>
	(shadowOf(node) ?? document).activeElement;

/** Returns the element the keyboard is on, as `node`'s side sees it; none when focus is on nothing. */
export function keyboardAt(node: Node): HTMLElement | undefined {
	const at = focusedNear(node);
	return at instanceof HTMLElement && at !== document.body ? at : undefined;
}

/** Tells whether focus, as `node`'s side sees it, is on nothing or inside `within`: gone with what closed. */
export function focusLost(node: Node, within?: Node): boolean {
	const now = focusedNear(node);
	return !now || now === document.body || !!within?.contains(now);
}

/** Finds where a style element for `node` goes: its shadow root, else the page's head. */
export const styleParent = (node: Node): ParentNode =>
	shadowOf(node) ?? document.head;

/**
 * Finds where an element shown over the page for `node` goes (a maximized table): the page's body, or
 * inside a shadow root the element carrying its color scheme, so the theme still reaches it.
 */
export function overlayParent(node: Element): ParentNode {
	const shadow = shadowOf(node);
	if (!shadow) return document.body;
	return node.closest('[data-color-scheme]') ?? shadow;
}
