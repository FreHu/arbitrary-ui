import { inStore } from '#web/idb.ts';

/** Records a user action just before a freeze. */
export interface Crumb {
	t: number;
	/** Names the kind: click, contextmenu, key, change */
	kind: string;
	/** Describes what was acted on: "button "Bar" in .au-grouped", "select = 32-midi-song". */
	what: string;
}

/** Records the page's pulse, four times a second. */
export interface Beat {
	t: number;
	/** Counts ResizeObserver callbacks since the last beat. */
	resizes: number;
	/** Lists elements those callbacks were about, most first. */
	resized: string[];
	frames: number;
	/** Holds the longest main-thread task since the last beat, ms. */
	longestTask: number;
}

export interface Report {
	at: string;
	lastBeatAt: number;
	url: string;
	crumbs: Crumb[];
	beats: Beat[];
	/** Is set when the page answered again; absent when it never did (killed or reloaded). */
	recoveredAfterMs?: number;
}

const DB = 'arbitrary-ui-debug';
const STORE = 'freezes';

export async function saveReport(report: Report): Promise<void> {
	await inStore(DB, STORE, 'readwrite', (s) => s.put(report, 'last'));
}

/** Returns the last freeze, removing it once read so it's reported once. */
export const takeReport = () =>
	inStore(DB, STORE, 'readwrite', (s) => {
		const get = s.get('last') as IDBRequest<Report | undefined>;
		get.onsuccess = () => s.delete('last');
		return get;
	});

/** Turns the report into text to paste into a bug: actions, then the pulse leading up to it. */
export function reportText(r: Report): string {
	const t0 = r.lastBeatAt;
	const rel = (t: number) => `${((t - t0) / 1000).toFixed(1)}s`;
	return [
		`Freeze at ${r.at} on ${r.url}`,
		r.recoveredAfterMs === undefined
			? 'The page never answered again.'
			: `The page answered again after ${(r.recoveredAfterMs / 1000).toFixed(1)}s.`,
		'',
		'Last actions (time before the last heartbeat):',
		...r.crumbs.map((c) => `  ${rel(c.t)}  ${c.kind}  ${c.what}`),
		'',
		'Pulse (per quarter second):',
		...r.beats.map(
			(b) =>
				`  ${rel(b.t)}  frames ${b.frames}  resizes ${b.resizes}${b.resized.length ? ` (${b.resized.join(', ')})` : ''}  longest task ${Math.round(b.longestTask)}ms`
		)
	].join('\n');
}
