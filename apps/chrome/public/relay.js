// Keeps this tab's captures from hook.js and streams them to a side panel watching the tab. hook.js
// reads response bodies only while one watches: other pages pay for a URL and a status, not a copy.
// capture.ts holds the types and the same rules (withCapture and trimCaptures, withMissed);
// capture.spec.ts runs both, and `npm run check` holds this file to the types.
/** @import { Capture, Missed, PageMessage, RelayMessage } from '../src/capture' */
(() => {
	const KEEP = 40;
	const MAX_STORED = 32 * 1024 * 1024;
	const WATCH_PORT = 'arbitrary-ui-watch';
	/** A panel that watched the tab before this page loaded reconnects well within this. */
	const RECONNECT_MS = 5000;

	/** @type {Capture[]} */
	const captures = [];
	/** @type {Missed[]} */
	let missed = [];
	/** @type {Set<chrome.runtime.Port>} */
	const ports = new Set();
	let next = 0;

	/** @param {boolean} on */
	const tellHook = (on) => {
		/** @type {PageMessage} */
		const msg = { arbitraryUi: 'watch', on };
		window.postMessage(msg, location.origin);
	};
	/** @param {RelayMessage} msg */
	const send = (msg) => {
		for (const p of ports) p.postMessage(msg);
	};

	/** @param {Extract<PageMessage, { arbitraryUi: 'capture' }>} r */
	function addCapture({ method, url, status, text, at }) {
		// Pages refetch the same thing (polling, animations); one entry counts the repeats.
		const same = captures.findIndex(
			(c) => c.method === method && c.url === url && c.text === text
		);
		/** @type {Capture} */
		let capture;
		if (same < 0)
			capture = { id: next++, method, url, status, text, at, count: 1 };
		else {
			const [old] = captures.splice(same, 1);
			capture = { ...old, status, at, count: old.count + 1 };
		}
		captures.push(capture);
		if (captures.length > KEEP) captures.shift();
		let stored = captures.reduce((n, c) => n + c.text.length, 0);
		while (captures.length && stored > MAX_STORED)
			stored -= /** @type {Capture} */ (captures.shift()).text.length;
		send({ type: 'capture', capture });
	}

	/** @param {Extract<PageMessage, { arbitraryUi: 'missed' }>} r */
	function addMissed({ method, url, status, size, at }) {
		const same = missed.find((m) => m.method === method && m.url === url);
		/** @type {Missed} */
		const m = { method, url, status, size, at, count: (same?.count ?? 0) + 1 };
		missed = [...missed.filter((x) => x !== same), m].slice(-KEEP);
		send({ type: 'missed', missed: m });
	}

	/** @param {unknown} v */
	const isText = (v) => typeof v === 'string';
	/** @param {unknown} v */
	const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

	// Any script in the page can post these, as hook.js does: only well-formed ones are taken, so a
	// forged one can't break the list for every capture after it.
	window.addEventListener('message', (e) => {
		if (e.source !== window) return;
		/** @type {Record<string, unknown> | null | undefined} */
		const d = e.data;
		if (
			!d
			|| !isText(d.method)
			|| !isText(d.url)
			|| !isNumber(d.status)
			|| !isNumber(d.at)
		)
			return;
		if (d.arbitraryUi === 'capture' && isText(d.text))
			addCapture(
				/** @type {Extract<PageMessage, { arbitraryUi: 'capture' }>} */ (d)
			);
		else if (
			d.arbitraryUi === 'missed'
			&& (d.size === undefined || isNumber(d.size))
		)
			addMissed(
				/** @type {Extract<PageMessage, { arbitraryUi: 'missed' }>} */ (d)
			);
	});

	chrome.runtime.onConnect.addListener((port) => {
		if (port.name !== WATCH_PORT) return;
		ports.add(port);
		tellHook(true);
		/** @type {RelayMessage[]} */
		const first = [
			{ type: 'hello', page: location.href, missed },
			...captures.map(
				(capture) => /** @type {const} */ ({ type: 'capture', capture })
			)
		];
		for (const msg of first) port.postMessage(msg);
		port.onDisconnect.addListener(() => {
			ports.delete(port);
			if (!ports.size) tellHook(false);
		});
	});

	// A panel watching this tab as it loads (it asked for a reload to capture): read bodies from the
	// start, before it reconnects. One that closed meanwhile never does; stop after a while.
	chrome.runtime.sendMessage({ type: 'watched?' }).then(
		(watched) => {
			if (ports.size) return;
			tellHook(!!watched);
			if (watched)
				setTimeout(() => {
					if (ports.size) return;
					tellHook(false);
					chrome.runtime.sendMessage({ type: 'unwatch' }).catch(() => {});
				}, RECONNECT_MS);
		},
		() => ports.size || tellHook(false)
	);
})();
