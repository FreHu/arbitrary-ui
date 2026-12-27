/// <reference lib="webworker" />
/**
 * Records main-thread freezes as a flight recorder. The page posts heartbeats and breadcrumbs; a frozen
 * page stops posting, and this worker, still running, writes down what led up to it.
 */
import {
	reportText,
	saveReport,
	type Beat,
	type Crumb,
	type Report
} from './freeze-store';

/** Saves a report in the browser for the next load, and in dev hands it to the server straight away. */
function keep(r: Report) {
	saveReport(r).catch((e: unknown) =>
		console.error("Freeze recorder: couldn't keep the report", e)
	);
	if (import.meta.env.DEV)
		void fetch('/__freeze', { method: 'POST', body: reportText(r) }).catch(
			() => {}
		);
}

/** Sets how long silence, with the tab visible, counts as a freeze (ms). */
let stallMs = 3000;
const KEEP_CRUMBS = 40;
const KEEP_BEATS = 24;

/** Appends, dropping the oldest once there are more than `max`. */
function pushCapped<T>(list: T[], item: T, max: number) {
	list.push(item);
	if (list.length > max) list.shift();
}

const crumbs: Crumb[] = [];
const beats: Beat[] = [];
let last = Date.now();
let visible = true;
/** Says the browser is asking the reader something (askingReader), until the page beats again. */
let asking = false;
let open: Report | undefined;
let url = '';

self.onmessage = (e: MessageEvent) => {
	const m = e.data as
		| { type: 'beat'; beat: Beat; visible: boolean; url: string }
		| { type: 'crumb'; crumb: Crumb }
		| { type: 'asking' }
		| { type: 'stall'; ms: number };
	if (m.type === 'stall') {
		stallMs = m.ms;
		return;
	}
	if (m.type === 'asking') {
		asking = true;
		return;
	}
	if (m.type === 'crumb') {
		pushCapped(crumbs, m.crumb, KEEP_CRUMBS);
		return;
	}
	const now = Date.now();
	if (open) {
		// The page came back: the freeze has an end.
		open.recoveredAfterMs = now - open.lastBeatAt;
		keep(open);
		open = undefined;
	}
	last = now;
	asking = false;
	visible = m.visible;
	url = m.url;
	pushCapped(beats, m.beat, KEEP_BEATS);
};

setInterval(() => {
	// Before the first beat there is no silence to measure: a worker that loads late starts while the
	// page's messages are still on their way.
	if (open || asking || !visible || !beats.length) return;
	const silent = Date.now() - last;
	if (silent < stallMs) return;
	open = {
		at: new Date().toISOString(),
		lastBeatAt: last,
		url,
		crumbs: [...crumbs],
		beats: [...beats]
	};
	keep(open);
}, 500);
