/** A user action just before a freeze. */
export interface Crumb {
	t: number;
	/** click, contextmenu, key, change */
	kind: string;
	/** What was acted on: "button "Bar" in .au-grouped", "select = 32-midi-song". */
	what: string;
}

/** The page's pulse, four times a second. */
export interface Beat {
	t: number;
	/** ResizeObserver callbacks since the last beat. */
	resizes: number;
	/** Elements those callbacks were about, most first. */
	resized: string[];
	frames: number;
	/** Longest main-thread task since the last beat, ms. */
	longestTask: number;
}

export interface Report {
	at: string;
	lastBeatAt: number;
	url: string;
	crumbs: Crumb[];
	beats: Beat[];
	/** Set when the page answered again; absent when it never did (killed or reloaded). */
	recoveredAfterMs?: number;
}

const DB = 'arbitrary-ui-debug';
const STORE = 'freezes';

function db(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const r = indexedDB.open(DB, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(STORE);
		r.onsuccess = () => resolve(r.result);
		r.onerror = () => reject(r.error);
	});
}

export async function saveReport(report: Report): Promise<void> {
	const d = await db();
	await new Promise<void>((resolve, reject) => {
		const tx = d.transaction(STORE, 'readwrite');
		tx.objectStore(STORE).put(report, 'last');
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	d.close();
}

/** The last freeze, removed once read so it's reported once. */
export async function takeReport(): Promise<Report | undefined> {
	const d = await db();
	const report = await new Promise<Report | undefined>((resolve, reject) => {
		const tx = d.transaction(STORE, 'readwrite');
		const s = tx.objectStore(STORE);
		const get = s.get('last');
		get.onsuccess = () => {
			s.delete('last');
			resolve(get.result as Report | undefined);
		};
		tx.onerror = () => reject(tx.error);
	});
	d.close();
	return report;
}

/** The report as text to paste into a bug: actions, then the pulse leading up to it. */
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
