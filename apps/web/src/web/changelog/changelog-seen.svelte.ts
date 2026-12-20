/**
 * Remembers the newest version this browser has shown, to tell what came since. A first visit has
 * no old version to compare with: nothing is new then, and the newest counts as seen.
 */
import { load, save } from '@arbitrary-ui/core/input/storage';
import {
	entriesAfter,
	isVersion,
	type ChangelogEntry
} from '@arbitrary-ui/core/changelog/changelog';

const SEEN = 'arbitrary-ui:changelog-seen';

export class ChangelogSeen {
	readonly entries: ChangelogEntry[];
	#seen = $state<string | null>(null);

	constructor(entries: ChangelogEntry[]) {
		this.entries = entries;
		const kept = load(SEEN);
		this.#seen = kept !== null && isVersion(kept) ? kept : null;
		if (this.#seen === null) this.#markSeen();
	}

	/** Says changes came since the reader last looked. */
	get unseen() {
		return entriesAfter(this.entries, this.#seen).length > 0;
	}
	/** Marks every change seen, and returns the version seen before, for marking what came since. */
	open(): string | null {
		const since = this.#seen;
		this.#markSeen();
		return since;
	}

	#markSeen() {
		const newest = this.entries[0]?.version;
		if (!newest) return;
		save(SEEN, newest);
		this.#seen = newest;
	}
}
