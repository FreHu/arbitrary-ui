// Reads what changed in the app from CHANGELOG.md at the repository's root: a dated heading
// (`## 2026-11-17`) per release, newest first, a bullet under it for each change a reader sees.
import { load, save } from '@arbitrary-ui/core/input/storage';

export interface ChangelogEntry {
	/** Holds the release's date, `2026-11-17`, which names the version. */
	date: string;
	/** Holds the markdown under its heading. */
	markdown: string;
}

const HEADING = /^##[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*$/;

/** Lists the entries in the file's order. Text before the first dated heading is ignored. */
export function parseChangelog(text: string): ChangelogEntry[] {
	const entries: { date: string; lines: string[] }[] = [];
	let open: string[] | undefined;
	for (const line of text.split(/\r?\n/)) {
		const heading = HEADING.exec(line);
		if (heading) {
			open = [];
			entries.push({ date: heading[1], lines: open });
		} else if (/^##[ \t]/.test(line)) open = undefined;
		else open?.push(line);
	}
	return entries
		.map((e) => ({ date: e.date, markdown: e.lines.join('\n').trim() }))
		.filter((e) => e.markdown !== '');
}

/** Lists the entries newer than the one last seen; none for a reader who has seen nothing yet. */
export function entriesAfter(
	entries: ChangelogEntry[],
	seen: string | null
): ChangelogEntry[] {
	if (seen === null) return [];
	return entries.filter((e) => e.date > seen);
}

const SEEN = 'arbitrary-ui:changelog-seen';

/** Returns the newest entry's date this browser has shown the reader, or null on a first visit. */
export const seenChangelog = () => load(SEEN);

export const markChangelogSeen = (date: string) => save(SEEN, date);
