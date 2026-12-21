// Remembers, for this tab only, whether it shows Home or a document, so the next load tells a refresh
// on Home (stays on Home) from a new visit (reopens the last remembered file). It holds that one word,
// never anything of a file. sessionStorage lives as long as the tab: a new tab, a bookmark or the
// installed app started has none.

const KEY = 'arbitrary-ui:tab-shows';

/** Names what the tab shows: Home with no document, or a document (a file, an example, text). */
export type TabShows = 'home' | 'document';

/** Returns what this tab showed before this load; undefined on a new visit. */
export function tabShowed(): TabShows | undefined {
	try {
		const v = sessionStorage.getItem(KEY);
		return v === 'home' || v === 'document' ? v : undefined;
	} catch {
		return undefined;
	}
}

/** Remembers what this tab shows now, for its next load. */
export function keepTabShows(shows: TabShows) {
	try {
		sessionStorage.setItem(KEY, shows);
	} catch {
		/* storage unavailable */
	}
}
