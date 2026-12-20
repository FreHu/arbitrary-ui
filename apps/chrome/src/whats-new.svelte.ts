// Shows What's new in the side panel after the extension updated, inside the panel rather than as a
// notification (core's changelog/whats-new.ts decides). The version last shown (or installed) and
// the setting live in chrome.storage.local, shared by every window and kept across restarts.
import {
	parseChangelog,
	type ChangelogEntry
} from '@arbitrary-ui/core/changelog/changelog';
import {
	DEFAULT_WHATS_NEW_AFTER,
	takeWhatsNew,
	whatsNewAfter,
	whatsNewEntries,
	type WhatsNewAfter
} from '@arbitrary-ui/core/changelog/whats-new';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';

/** Names the chrome.storage.local key holding the version last shown in What's new, or installed. */
export const SEEN_KEY = 'seenVersion';
/** Names the chrome.storage.local key holding how large an update must be to show What's new. */
export const AFTER_KEY = 'whatsNewAfter';

export class WhatsNew {
	/** Holds the versions to show, newest first; empty while nothing shows. */
	entries = $state.raw<ChangelogEntry[]>([]);
	#after = $state<WhatsNewAfter>(DEFAULT_WHATS_NEW_AFTER);

	/** Holds how large an update must be to show What's new, as picked in the display settings. */
	get after() {
		return this.#after;
	}
	set after(value: WhatsNewAfter) {
		this.#after = value;
		inBackground(chrome.storage.local.set({ [AFTER_KEY]: value }));
	}

	/**
	 * Reads the setting, then checks the running version against the one last shown, storing it
	 * before anything shows: a reload, or the panel in another window, shows nothing.
	 */
	async start() {
		const kept = await chrome.storage.local.get([SEEN_KEY, AFTER_KEY]);
		this.#after = whatsNewAfter(kept[AFTER_KEY]);
		const running = chrome.runtime.getManifest().version;
		const since = await takeWhatsNew(
			{
				get: () => kept[SEEN_KEY],
				set: (version) => chrome.storage.local.set({ [SEEN_KEY]: version })
			},
			running,
			this.#after
		);
		if (!since) return;
		// Loaded only now: the changelog stays out of the panel's first load.
		const { default: changelog } = await import('../../../CHANGELOG.md?raw');
		this.entries = whatsNewEntries(parseChangelog(changelog), since, running);
	}

	close() {
		this.entries = [];
	}
}
