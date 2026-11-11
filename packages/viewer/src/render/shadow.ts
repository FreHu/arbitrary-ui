// A host may put the viewer in a shadow root (the <arbitrary-ui> tag), where the page's styles
// don't reach and its document doesn't see in: what the viewer adds to the page goes inside.

/** The shadow root `node` is in, if any. */
export function shadowOf(node: Node): ShadowRoot | undefined {
	const root = node.getRootNode();
	return root instanceof ShadowRoot ? root : undefined;
}

/** The focused element as `node`'s side sees it: from outside a shadow root, it is the root's host. */
export const focusedNear = (node: Node) =>
	(shadowOf(node) ?? document).activeElement;

/** Where a style element for `node` goes: its shadow root, else the page's head. */
export const styleParent = (node: Node): ParentNode =>
	shadowOf(node) ?? document.head;

/**
 * Where an element shown over the page for `node` goes (a maximized table): the page's body, or
 * inside a shadow root the element carrying its colour scheme, so the theme still reaches it.
 */
export function overlayParent(node: Element): ParentNode {
	const shadow = shadowOf(node);
	if (!shadow) return document.body;
	return node.closest('[data-theme]') ?? shadow;
}
