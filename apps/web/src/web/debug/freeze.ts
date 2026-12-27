/**
 * Records freezes, page side: breadcrumbs of what the user did, and a heartbeat carrying
 * resize, frame and long-task counts. The worker (freeze.worker.ts) keeps the record and saves
 * it when the heartbeat stops; the next load reports it. A browser that stops the page to ask the
 * reader something is no freeze (askingReader).
 */
import type { Beat, Crumb } from './freeze-store';

const BEAT_MS = 250;
/** Sets the resize callbacks per second that only a layout feedback loop produces. */
const RESIZE_STORM = 400;

let worker: Worker | undefined;
const post = (m: unknown) => worker?.postMessage(m);

/**
 * Tells the recorder the browser is about to ask the reader something, which may stop the page until
 * they answer: silence from here to the next heartbeat is theirs, not a freeze. Call it right before.
 */
export const askingReader = () => post({ type: 'asking' });

/** Describes an element, e.g. "button "Bar" in .au-grouped": enough to find the control again. */
function describe(el: Element | null): string {
	if (!el) return '?';
	const target =
		el.closest('button, a, select, input, summary, th, td, canvas') ?? el;
	const tag = target.tagName.toLowerCase();
	const label =
		target.getAttribute('aria-label')
		?? (target as HTMLElement).textContent
			?.slice(0, 200)
			.trim()
			.replace(/\s+/g, ' ')
			.slice(0, 40)
		?? '';
	return `${tag}${label ? ` "${label}"` : ''}${where(target)}`;
}

/** Finds the nearest app class: `.au-bars`, `.au-table-block`… */
function where(el: Element): string {
	for (let e: Element | null = el; e; e = e.parentElement)
		for (const c of e.classList) if (c.startsWith('au-')) return ` in .${c}`;
	return '';
}

function crumb(kind: string, what: string) {
	const c: Crumb = {
		t: Date.now(),
		kind,
		what
	};
	post({ type: 'crumb', crumb: c });
}

let resizes = 0;
const resized = new Map<string, number>();
let frames = 0;
let longest = 0;

/** Counts every ResizeObserver callback, by the element it was about. */
function countResizes() {
	const Native = window.ResizeObserver;
	window.ResizeObserver = class extends Native {
		constructor(cb: ResizeObserverCallback) {
			super((entries, ro) => {
				resizes += entries.length;
				for (const e of entries) {
					// No innerText here: it forces layout, inside what may be a layout loop.
					const k = `${e.target.tagName.toLowerCase()}${where(e.target)}`;
					resized.set(k, (resized.get(k) ?? 0) + 1);
				}
				cb(entries, ro);
			});
		}
	};
}

/** Starts the recorder; a spec sets how long silence counts as a freeze (ms), to hold its page for less. */
export function startFreezeRecorder(stallMs?: number) {
	if (worker || typeof Worker === 'undefined') return;
	try {
		worker = new Worker(new URL('./freeze.worker.ts', import.meta.url), {
			type: 'module'
		});
	} catch {
		return;
	}
	if (stallMs !== undefined) post({ type: 'stall', ms: stallMs });
	countResizes();
	// Print, from the app or the browser's menu, and "Leave site?" stop the page while their dialog
	// shows. A reader who leaves would else be told on the next visit that the page froze.
	addEventListener('beforeprint', askingReader);
	addEventListener('beforeunload', askingReader);
	const opts = { capture: true, passive: true };
	addEventListener(
		'click',
		(e) => crumb('click', describe(e.target as Element)),
		opts
	);
	addEventListener(
		'contextmenu',
		(e) => crumb('contextmenu', describe(e.target as Element)),
		opts
	);
	addEventListener(
		'keydown',
		(e: KeyboardEvent) => {
			// Keys that act, not the text typed into the editor.
			if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
			if (e.key.length > 1 || e.ctrlKey || e.metaKey || e.altKey)
				crumb(
					'key',
					`${e.ctrlKey ? 'Ctrl+' : ''}${e.key} on ${describe(e.target as Element)}`
				);
		},
		opts
	);
	addEventListener(
		'change',
		(e) => {
			const t = e.target as HTMLSelectElement;
			if (t.tagName === 'SELECT')
				crumb('change', `${describe(t)} = ${t.value}`);
		},
		opts
	);
	try {
		new PerformanceObserver((list) => {
			for (const e of list.getEntries())
				longest = Math.max(longest, e.duration);
		}).observe({ type: 'longtask', buffered: false });
	} catch {
		// No long-task timing in this browser; the rest still works.
	}
	const frame = () => {
		frames++;
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);

	let storm = 0;
	setInterval(() => {
		const top = [...resized].sort((a, b) => b[1] - a[1]).slice(0, 3);
		const beat: Beat = {
			t: Date.now(),
			resizes,
			resized: top.map(([k, n]) => `${k} ×${n}`),
			frames,
			longestTask: longest
		};
		// A loop that keeps the page alive but busy: say so while it happens, not only after.
		storm = resizes > (RESIZE_STORM * BEAT_MS) / 1000 ? storm + 1 : 0;
		if (storm === 8)
			console.warn('[freeze recorder] resize loop for 2s:', beat.resized);
		post({
			type: 'beat',
			beat,
			visible: document.visibilityState === 'visible',
			url: location.href
		});
		resizes = 0;
		resized.clear();
		frames = 0;
		longest = 0;
	}, BEAT_MS);
}
