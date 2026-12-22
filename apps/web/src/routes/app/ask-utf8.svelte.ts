// Asks before a file leaves its encoding, which lacks a character typed into it, in the app's own dialog
// (Utf8Dialog). Nothing is written while the question is open.
import type { Unfit } from './file-on-disk.svelte.ts';

/** Holds the save being asked about, which Utf8Dialog shows. */
export const utf8Ask = $state<{
	current?: Unfit & { answer(yes: boolean): void };
}>({});

/** Asks whether to save the file as UTF-8; resolves false for going back to the text, and for Escape. */
export function askUtf8(q: Unfit): Promise<boolean> {
	// A question still open is a no: only one shows.
	utf8Ask.current?.answer(false);
	return new Promise((resolve) => {
		utf8Ask.current = {
			...q,
			answer(yes) {
				utf8Ask.current = undefined;
				resolve(yes);
			}
		};
	});
}
