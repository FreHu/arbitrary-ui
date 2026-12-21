// Focus the page puts somewhere for the reader, which shows no tooltip (tooltip.svelte.ts asks).

/** Holds what focusQuietly is focusing, while it does. */
let quietFocus: Element | undefined;

/**
 * Focuses `el` without showing its tooltip: focus the page puts somewhere for the reader (a menu's
 * first item as it opens, the button it opened from as it closes), not a key that went there. The
 * tooltip shows once a key moves focus to it again.
 */
export function focusQuietly(el: HTMLElement, options?: FocusOptions) {
	quietFocus = el;
	try {
		el.focus(options);
	} finally {
		quietFocus = undefined;
	}
}

/** Tells whether `el` is getting focus from focusQuietly, so its tooltip stays hidden. */
export const focusedQuietly = (el: Element) => el === quietFocus;
