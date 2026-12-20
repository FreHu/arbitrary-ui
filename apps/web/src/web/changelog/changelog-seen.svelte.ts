/**
 * Remembers the newest version this browser has shown, to tell what came since, and opens What's
 * new by itself after an update that reaches the reader's setting (core's changelog/whats-new.ts
 * decides, as in the extensions). A first visit has no old version to compare with: nothing is new
 * then, and the newest counts as seen. An update under the setting opens nothing; the home page's
 * tile still says changes came, and its dialog marks them.
 */
import { load, save } from '@arbitrary-ui/core/input/storage';
import {
	entriesAfter,
	isVersion,
	type ChangelogEntry
} from '@arbitrary-ui/core/changelog/changelog';
import {
	checkWhatsNew,
	whatsNewAfter,
	type WhatsNewAfter
} from '@arbitrary-ui/core/changelog/whats-new';

const SEEN = 'arbitrary-ui:changelog-seen';
const AFTER = 'arbitrary-ui:whats-new-after';

export class ChangelogSeen {
	readonly entries: ChangelogEntry[];
	/** Holds the version seen before an update that opens What's new by itself; null when it doesn't. */
	readonly updatedFrom: string | null = null;
	#seen = $state<string | null>(null);
	#after = $state<WhatsNewAfter>(whatsNewAfter(load(AFTER)));

	constructor(entries: ChangelogEntry[]) {
		this.entries = entries;
		const kept = load(SEEN);
		const newest = entries[0]?.version;
		this.#seen = kept !== null && isVersion(kept) ? kept : null;
		if (!newest) return;
		const check = checkWhatsNew(kept, newest, this.#after);
		// Stored before anything shows: a reload, or another tab, opens nothing.
		if (check.store) {
			save(SEEN, check.store);
			this.#seen = check.store;
		}
		this.updatedFrom = check.since ?? null;
	}

	/** Holds how large an update must be to open What's new by itself, as picked in Settings. */
	get after() {
		return this.#after;
	}
	set after(value: WhatsNewAfter) {
		this.#after = value;
		save(AFTER, value);
	}

	/** Says changes came since the reader last looked. */
	get unseen() {
		return entriesAfter(this.entries, this.#seen).length > 0;
	}
	/** Marks every change seen, and returns the version seen before, for marking what came since. */
	open(): string | null {
		const since = this.#seen;
		const newest = this.entries[0]?.version;
		if (newest) {
			save(SEEN, newest);
			this.#seen = newest;
		}
		return since;
	}
}
