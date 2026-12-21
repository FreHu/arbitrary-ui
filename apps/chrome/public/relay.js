// Runs beside hook.js, on the same pages: a site the person granted, or a tab they clicked the
// toolbar button on.
// Keeps this tab's captures from hook.js and streams them to a side panel watching the tab. hook.js
// reads response bodies only while one watches: other pages pay for a URL and a status, not a copy.
// capture.ts holds the types and the same rules (withCapture and trimCaptures, withMissed);
// capture.spec.ts runs both, and `npm run check` holds this file to the types.
/** @import { Capture, CapturedResponse, Missed, MissedResponse, PageDocument, PageMessage, PageHead, PageScript, PageScripts, PickedBlock, RelayHandle, RelayMessage } from '../src/capture' */
(() => {
	// Put in a second time, it would answer every panel twice. The handle is how pick.js reaches it:
	// this window is the extension's isolated world, which the page's scripts can't see.
	const marks = /** @type {{ arbitraryUiRelay?: RelayHandle }} */ (
		/** @type {unknown} */ (window)
	);
	if (marks.arbitraryUiRelay) return;
	/** The page was under way when this started: what it loaded before isn't known, even as missed. */
	const late = (window.document?.readyState ?? 'loading') !== 'loading';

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
	const MAX_BYTES = 20 * 1024 * 1024;
	/** Mirrors capture.ts's TEXT_DOCUMENT: what the browser shows as text and may be data. */
	const TEXT_DOCUMENT =
		/^text\/(?!html|css|javascript|ecmascript|xml)|\bjson\b|\+json|yaml|\btoml\b|ndjson/i;

	/**
	 * Reads the page itself, when the tab shows a file as text and not an HTML page (`orders.json` opened
	 * by its address), from the tab as it is, so nothing is fetched and a late start misses
	 * nothing. Read afresh for each panel, not kept. The panel decides whether it is data.
	 * @returns {PageDocument | undefined}
	 */
	function pageDocument() {
		const doc = window.document;
		const contentType = doc?.contentType ?? '';
		if (!TEXT_DOCUMENT.test(contentType)) return undefined;
		// The browser puts such a file in one <pre>; beside it, for JSON, its own pretty-print box.
		const text =
			doc.querySelector('body > pre')?.textContent ?? doc.body?.innerText;
		if (!text) return undefined;
		if (text.length > MAX_BYTES) {
			// Said once, as missed with why, rather than the panel reading as if the page held nothing.
			if (!missed.some((m) => m.url === location.href && m.why))
				addMissed({
					method: 'GET',
					url: location.href,
					status: 200,
					size: text.length,
					at: Date.now(),
					why: 'tooLarge'
				});
			return undefined;
		}
		return {
			url: location.href,
			contentType,
			text,
			at: Date.now()
		};
	}
	/** Mirrors capture.ts's SCRIPT_SELECTOR. */
	const SCRIPT_SELECTOR =
		'script[type="application/ld+json" i], script[type="application/json" i]';

	/**
	 * Reads an HTML page's JSON `<script>` blocks, with their attributes, as written, up to MAX_BYTES
	 * together. Read afresh for each panel, as the page itself is; the panel decides what each is.
	 * @returns {PageScripts | undefined}
	 */
	function pageScripts() {
		const doc = window.document;
		if (!doc?.querySelectorAll || TEXT_DOCUMENT.test(doc.contentType ?? ''))
			return undefined;
		/** @type {PageScript[]} */
		const scripts = [];
		let bytes = 0;
		for (const s of doc.querySelectorAll(SCRIPT_SELECTOR)) {
			const text = s.textContent ?? '';
			bytes += text.length;
			if (bytes > MAX_BYTES) break;
			if (!text.trim()) continue;
			/** @type {Record<string, string>} */
			const attributes = {};
			for (const a of s.attributes ?? []) attributes[a.name] = a.value;
			scripts.push({ attributes, text });
		}
		const head = pageHead(doc);
		if (!scripts.length && !head) return undefined;
		return {
			url: location.href,
			scripts,
			...(head && { head }),
			at: Date.now()
		};
	}

	/** Caps how many meta tags and links are read: a page's head holds dozens, not thousands. */
	const MAX_HEAD_TAGS = 500;

	/**
	 * Reads what a page's markup says about it without showing it: its language, every `<title>`
	 * outside a drawing, each `<meta>` with a name or property, each `<link>` with a rel. As written;
	 * core's headEntry decides what it means.
	 * @param {Document} doc
	 * @returns {PageHead | undefined}
	 */
	function pageHead(doc) {
		const titles = [...doc.querySelectorAll('title')]
			.filter((t) => !t.closest('svg'))
			.map((t) => t.textContent ?? '');
		/** @type {PageHead['metas']} */
		const metas = [];
		for (const m of [...doc.querySelectorAll('meta[content]')].slice(
			0,
			MAX_HEAD_TAGS
		)) {
			const name = m.getAttribute('name') ?? undefined;
			const property = m.getAttribute('property') ?? undefined;
			if (!name && !property) continue;
			metas.push({ name, property, content: m.getAttribute('content') ?? '' });
		}
		/** @type {PageHead['links']} */
		const links = [];
		for (const l of [...doc.querySelectorAll('link[rel][href]')].slice(
			0,
			MAX_HEAD_TAGS
		)) {
			const a = /** @type {HTMLLinkElement} */ (l);
			links.push({
				rel: a.rel,
				href: a.href,
				hreflang: a.hreflang || undefined
			});
		}
		const lang = doc.documentElement?.lang || undefined;
		if (!titles.length && !metas.length && !links.length && !lang)
			return undefined;
		return { lang, titles, metas, links };
	}

	/** @param {Iterable<chrome.runtime.Port>} to */
	function tellDocument(to) {
		const document = pageDocument();
		const scripts = pageScripts();
		for (const p of to) {
			if (document) p.postMessage({ type: 'document', document });
			if (scripts) p.postMessage({ type: 'scripts', scripts });
		}
	}
	// Whole only once the page has loaded: panels watching by then are told here, later ones as
	// they connect.
	window.addEventListener('load', () => tellDocument(ports));

	/** @param {RelayMessage} msg */
	const send = (msg) => {
		for (const p of ports) p.postMessage(msg);
	};

	/** @param {CapturedResponse} r */
	function addCapture({ method, url, status, text, at, type }) {
		// Pages refetch the same thing (polling, animations); one entry counts the repeats.
		const same = captures.findIndex(
			(c) => c.method === method && c.url === url && c.text === text
		);
		/** @type {Capture} */
		let capture;
		if (same < 0)
			capture = {
				id: next++,
				method,
				url,
				status,
				text,
				at,
				count: 1,
				...(type && { type })
			};
		else {
			const [old] = captures.splice(same, 1);
			capture = {
				...old,
				status,
				at,
				count: old.count + 1
			};
		}
		captures.push(capture);
		if (captures.length > KEEP) captures.shift();
		let stored = captures.reduce((n, c) => n + c.text.length, 0);
		while (captures.length && stored > MAX_STORED)
			stored -= /** @type {Capture} */ (captures.shift()).text.length;
		send({ type: 'capture', capture });
	}

	/** @param {MissedResponse} r */
	function addMissed({ method, url, status, size, at, why }) {
		const same = missed.find((m) => m.method === method && m.url === url);
		/** @type {Missed} */
		const m = {
			method,
			url,
			status,
			size,
			at,
			count: (same?.count ?? 0) + 1,
			...(why && { why })
		};
		missed = [...missed.filter((x) => x !== same), m].slice(-KEEP);
		send({ type: 'missed', missed: m });
	}

	/** Mirrors capture.ts's PICKED_IDS. */
	const PICKED_IDS = -1_000_000;
	/**
	 * Holds the blocks the person picked on this page, kept apart from the responses: KEEP and
	 * MAX_STORED trim those, and a page polling an API mustn't push out what the person chose.
	 * @type {Capture[]}
	 */
	const picks = [];
	let picking = false;

	marks.arbitraryUiRelay = {
		/** @param {PickedBlock} block */
		pick({ text, label, name, code }) {
			if (text.length > MAX_BYTES) {
				addMissed({
					method: 'Picked',
					url: location.href,
					status: 200,
					size: text.length,
					at: Date.now(),
					why: 'tooLarge'
				});
				return;
			}
			// The same block picked again moves up as the newest, under its first id.
			const same = picks.findIndex((c) => c.text === text);
			const id = same < 0 ? PICKED_IDS - picks.length : picks[same].id;
			if (same >= 0) picks.splice(same, 1);
			/** @type {Capture} */
			const capture = {
				id,
				method: 'Picked',
				url: location.href,
				status: 200,
				text,
				at: Date.now(),
				count: 1,
				label,
				tooltip: location.href,
				picked: true,
				...(name && { name }),
				...(code && { code })
			};
			picks.push(capture);
			send({ type: 'capture', capture });
		},
		/** @param {boolean} on */
		picking(on) {
			picking = on;
			send({ type: 'picking', on });
		}
	};

	/** @param {unknown} v */
	const isText = (v) => typeof v === 'string';
	/** @param {unknown} v */
	const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

	// Holds a check for every field of the message, and only those: a field added to the type fails
	// npm run check until it is checked here.
	/** @type {{ [K in keyof CapturedResponse]-?: (v: unknown) => boolean }} */
	const CAPTURE_FIELDS = {
		method: isText,
		url: isText,
		status: isNumber,
		text: isText,
		at: isNumber,
		type: (v) => v === undefined || isText(v)
	};
	/** @type {{ [K in keyof MissedResponse]-?: (v: unknown) => boolean }} */
	const MISSED_FIELDS = {
		method: isText,
		url: isText,
		status: isNumber,
		size: (v) => v === undefined || isNumber(v),
		at: isNumber,
		why: (v) => v === undefined || v === 'tooLarge' || v === 'notText'
	};
	/**
	 * @param {Record<string, unknown>} d
	 * @param {Record<string, (v: unknown) => boolean>} fields
	 */
	const fits = (d, fields) =>
		Object.entries(fields).every(([k, ok]) => ok(d[k]));

	// Any script in the page can post these, as hook.js does: only well-formed ones are taken, so a
	// forged one can't break the list for every capture after it.
	window.addEventListener('message', (e) => {
		if (e.source !== window) return;
		/** @type {Record<string, unknown> | null | undefined} */
		const d = e.data;
		if (!d) return;
		if (d.arbitraryUi === 'capture' && fits(d, CAPTURE_FIELDS))
			addCapture(/** @type {CapturedResponse} */ (/** @type {unknown} */ (d)));
		else if (d.arbitraryUi === 'missed' && fits(d, MISSED_FIELDS))
			addMissed(/** @type {MissedResponse} */ (/** @type {unknown} */ (d)));
	});

	chrome.runtime.onConnect.addListener((port) => {
		if (port.name !== WATCH_PORT) return;
		ports.add(port);
		tellHook(true);
		/** @type {RelayMessage[]} */
		const first = [
			{
				type: 'hello',
				page: location.href,
				missed,
				late,
				picking
			},
			...[...captures, ...picks].map(
				(capture) => /** @type {const} */ ({ type: 'capture', capture })
			)
		];
		for (const msg of first) port.postMessage(msg);
		if (window.document?.readyState === 'complete') tellDocument([port]);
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
