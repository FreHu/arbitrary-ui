// Decides whether an extension shows What's new as it starts, from the version it last ran as. VS Code
// keeps that version in its global state, the browser extension in `chrome.storage.local`; both
// show the dialog inside their own page, never as a notification.
import {
	compareVersions,
	entriesAfter,
	isVersion,
	type ChangelogEntry
} from './changelog';

/** Names how large an update must be to show What's new: a new major, minor or patch version, or never. */
export const WHATS_NEW_AFTER = ['major', 'minor', 'patch', 'never'] as const;
export type WhatsNewAfter = (typeof WHATS_NEW_AFTER)[number];

/** Holds the default: a minor version or larger, so a patch stays silent. */
export const DEFAULT_WHATS_NEW_AFTER: WhatsNewAfter = 'minor';

/** Reads a stored or configured threshold, falling back to the default for anything else. */
export const whatsNewAfter = (value: unknown): WhatsNewAfter =>
	(WHATS_NEW_AFTER as readonly unknown[]).includes(value)
		? (value as WhatsNewAfter)
		: DEFAULT_WHATS_NEW_AFTER;

export interface WhatsNewCheck {
	/** Holds the version to store as last shown or installed, when it should replace the stored one. */
	store?: string;
	/** Holds the version seen before this update, when What's new shows; undefined when it doesn't. */
	since?: string;
}

/**
 * Compares the version stored, the one last shown or installed, with the one running:
 * - none stored, or not a version: a fresh install. Stores the running one, shows nothing.
 * - the same: a reload. Shows nothing.
 * - newer, and the bump reaches `after`: an update to show. Stores the running one and shows
 *   what came since. The caller stores before it shows, so a reload while it shows doesn't show
 *   it again.
 * - newer, under `after` (a patch, by default): stores nothing, shows nothing. The next update
 *   that reaches it lists every version since the one last shown, these patches' fixes included.
 * - newer, with `after` set to never: stores the running one as seen, shows nothing.
 * - older: a downgrade. Stores the running one, shows nothing.
 */
export function checkWhatsNew(
	stored: unknown,
	running: string,
	after: WhatsNewAfter
): WhatsNewCheck {
	if (!isVersion(running)) return {};
	if (typeof stored !== 'string' || !isVersion(stored))
		return { store: running };
	const order = compareVersions(running, stored);
	if (order === 0) return {};
	if (order < 0) return { store: running };
	// Off: every version counts as seen, so turning it back on brings news from then on.
	if (after === 'never') return { store: running };
	return reaches(stored, running, after)
		? { store: running, since: stored }
		: {};
}

/** Tells whether the step from `from` to `to` is at least as large as `after` asks. */
function reaches(from: string, to: string, after: WhatsNewAfter): boolean {
	if (after === 'never') return false;
	const [a, b] = [from.split('.'), to.split('.')];
	// The first of major, minor, patch that differs: 0, 1 or 2.
	const changed = [0, 1, 2].find((i) => a[i] !== b[i]) ?? 2;
	return changed <= WHATS_NEW_AFTER.indexOf(after);
}

/** Reads and writes the version last shown or installed, where the host keeps it. */
export interface SeenVersionStore {
	get(): unknown;
	set(version: string): Promise<void> | void;
}

/**
 * Checks the running version against the stored one and stores it before anything shows, so a
 * reload or a second window while What's new shows doesn't show it again. Returns the version
 * seen before when What's new should show.
 */
export async function takeWhatsNew(
	store: SeenVersionStore,
	running: string,
	after: WhatsNewAfter
): Promise<string | undefined> {
	const check = checkWhatsNew(await store.get(), running, after);
	if (check.store) await store.set(check.store);
	return check.since;
}

/** Lists the released entries after `since` up to the running version, newest first. */
export const whatsNewEntries = (
	entries: ChangelogEntry[],
	since: string,
	running: string
): ChangelogEntry[] =>
	entriesAfter(entries, since).filter(
		(e) => compareVersions(e.version, running) <= 0
	);
