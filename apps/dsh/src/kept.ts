// Keeps the toolbar's picks in the page's storage, an entry per setting, so a window never writes back
// what another one changed. Each is read afresh, as other windows write them too. The storage is
// DeepSeek Harness's page's: the names say whose.
import type { SettingsStore } from '@arbitrary-ui/viewer/settings.svelte.ts';

/** Starts the name of each setting's entry. */
export const PREFIX = 'dsh-arbitrary-ui:kept:';

export function createKeptStore(): SettingsStore {
	/** Set once a read failed: what is kept is unknown, so nothing is saved over it. */
	let unread = false;
	return {
		load(key) {
			try {
				return localStorage.getItem(PREFIX + key);
			} catch {
				unread = true;
				return null;
			}
		},
		save(key, value) {
			if (unread) return;
			try {
				localStorage.setItem(PREFIX + key, value);
			} catch {
				// The page refuses storage; this preview still keeps its picks.
			}
		}
	};
}
