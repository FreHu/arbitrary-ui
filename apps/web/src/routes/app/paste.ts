// Reads the clipboard from a tap: the one place that does. What the text is for is the caller's.
import { askingReader } from '#web/debug/freeze.ts';
import { askPaste } from './ask.svelte';

/**
 * Reads the text on the clipboard: empty where it holds none. A browser that refuses (blocked, dismissed,
 * no clipboard on a page without HTTPS) gets the reader a field to paste into, which needs no permission;
 * undefined where they cancel it. Call it straight from a click: Safari and Firefox refuse a read after
 * anything awaited.
 */
export async function readPasted(): Promise<string | undefined> {
	try {
		// Safari stops the page while its Paste bubble waits.
		askingReader();
		return await navigator.clipboard.readText();
	} catch {
		return (await readOnceAllowed()) ?? askPaste();
	}
}

/**
 * Reads again where the reader has just allowed it: Chrome on Android refuses the very read they allowed, as
 * its question still holds the page's focus. Undefined where the page isn't allowed, or the browser has no
 * such permission to ask about (Safari, Firefox).
 */
async function readOnceAllowed(): Promise<string | undefined> {
	try {
		const { state } = await navigator.permissions.query({
			// Missing from TypeScript's names, as only Chromium has it.
			name: 'clipboard-read' as PermissionName
		});
		if (state !== 'granted') return undefined;
		await focusBack();
		return await navigator.clipboard.readText();
	} catch {
		return undefined;
	}
}

/** Waits until the page has the focus again, or a second has passed. */
function focusBack(): Promise<void> {
	if (document.hasFocus()) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(late);
			removeEventListener('focus', done);
			resolve();
		};
		const late = setTimeout(done, 1000);
		addEventListener('focus', done);
	});
}
