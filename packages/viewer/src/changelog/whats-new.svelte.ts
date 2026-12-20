// Shows What's new after an update, for a host that keeps its storage behind an async key-value
// store (the browser extension's chrome.storage.local, Orca's plugin storage). Core's
// changelog/whats-new.ts decides; this holds what shows and the setting, for WhatsNewDialog and
// WhatsNewField.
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
import { inBackground } from '../render/in-background';

/** Names the key holding the version last shown in What's new, or installed. */
export const SEEN_KEY = 'seenVersion';
/** Names the key holding how large an update must be to show What's new. */
export const AFTER_KEY = 'whatsNewAfter';

/** Reads and writes the host's own storage, by key. */
export interface WhatsNewStorage {
	get(key: string): Promise<unknown>;
	set(key: string, value: string): Promise<unknown>;
}

export interface WhatsNewHost {
	storage: WhatsNewStorage;
	/** Holds the version running, as the host's manifest says. */
	running: string;
	/** Loads CHANGELOG.md's text, only when something shows: it stays out of the first load. */
	changelog: () => Promise<string>;
}

export class WhatsNew {
	/** Holds the versions to show, newest first; empty while nothing shows. */
	entries = $state.raw<ChangelogEntry[]>([]);
	#after = $state<WhatsNewAfter>(DEFAULT_WHATS_NEW_AFTER);
	readonly #host: WhatsNewHost;

	constructor(host: WhatsNewHost) {
		this.#host = host;
	}

	/** Holds how large an update must be to show What's new, as picked in the settings. */
	get after() {
		return this.#after;
	}
	set after(value: WhatsNewAfter) {
		this.#after = value;
		inBackground(this.#host.storage.set(AFTER_KEY, value));
	}

	/**
	 * Reads the setting, then checks the running version against the one last shown, storing it
	 * before anything shows: a reload, or another window or editor, shows nothing.
	 */
	async start() {
		const { storage, running } = this.#host;
		const [seen, after] = await Promise.all([
			storage.get(SEEN_KEY),
			storage.get(AFTER_KEY)
		]);
		this.#after = whatsNewAfter(after);
		const since = await takeWhatsNew(
			{
				get: () => seen,
				set: async (v) => {
					await storage.set(SEEN_KEY, v);
				}
			},
			running,
			this.#after
		);
		if (!since) return;
		const text = await this.#host.changelog();
		this.entries = whatsNewEntries(parseChangelog(text), since, running);
	}

	close() {
		this.entries = [];
	}
}
