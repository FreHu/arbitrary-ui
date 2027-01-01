import { tick } from 'svelte';

/** Finds the focused element, inside a shadow root too, where the viewer may sit. */
export function activeElement(): HTMLElement | null {
	// eslint-disable-next-line no-restricted-properties -- walks down from the page’s own.
	let a = document.activeElement;
	while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
	return a instanceof HTMLElement ? a : null;
}

/** Runs `work`, which may switch off the button that started it, and gives the focus back where that lost it. */
export async function keepingFocus<T>(work: () => Promise<T>): Promise<T> {
	const before = typeof document === 'undefined' ? null : activeElement();
	try {
		return await work();
	} finally {
		await tick();
		if (before?.isConnected && activeElement() === document.body)
			before.focus({ preventScroll: true });
	}
}

/**
 * Finds where something the viewer adds to the page goes so it takes the viewer's theme and styles:
 * the viewer `near` sits in (its shadow root's, in the `<arbitrary-ui>` tag), else the page's body.
 */
export const viewerRootOf = (near: Element | null | undefined): Element =>
	near?.closest('.au-root') ?? document.body;
