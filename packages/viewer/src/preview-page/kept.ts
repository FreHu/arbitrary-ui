// Holds what the reader picked on a preview page that the next one opens with: the view, the display
// settings. Each host keeps them in a store of its own, a value per key, so that a page writes back
// only what was picked on it, never what another one changed meanwhile.
import type { SettingsStore } from '../settings.svelte.ts';

/** Is read and written as the page's own storage is (core's `input/storage`). */
export interface Kept extends SettingsStore {
	/** Takes all of what is kept now, after another preview changed it. */
	replace(values: unknown): void;
}

/** Gives the string values of what was kept: anything else is another version's, or none. */
export const keptStrings = (read: unknown): Record<string, string> =>
	typeof read !== 'object' || read === null
		? {}
		: Object.fromEntries(
				Object.entries(read).filter(([, v]) => typeof v === 'string')
			);

/**
 * Holds what was kept when the page started (`start`), and hands `save` each value that changes.
 * `start` is undefined where it couldn't be read: nothing is saved then, as it would go over what is
 * there.
 */
export function kept(
	start: unknown,
	save: (key: string, value: string) => void
): Kept {
	let values = keptStrings(start);
	return {
		load: (key) => values[key] ?? null,
		save(key, value) {
			if (values[key] === value) return;
			values[key] = value;
			if (start !== undefined) save(key, value);
		},
		replace(next) {
			values = keptStrings(next);
		}
	};
}
