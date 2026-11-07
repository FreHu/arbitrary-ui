// Keeps this tab's captures from hook.js and streams them to a side panel watching the tab. hook.js
// reads response bodies only while one watches: other pages pay for a URL and a status, not a copy.
// capture.ts holds the types and the same rules (withCapture, withMissed); capture.spec.ts runs both.
(() => {
	const KEEP = 40;
	const MAX_STORED = 32 * 1024 * 1024;
	const WATCH_PORT = 'arbitrary-ui-watch';
	/** A panel that watched the tab before this page loaded reconnects well within this. */
	const RECONNECT_MS = 5000;

	const captures = [];
	let missed = [];
	const ports = new Set();
	let next = 0;

	const tellHook = (on) =>
		window.postMessage({ arbitraryUi: 'watch', on }, location.origin);
	const send = (msg) => {
		for (const p of ports) p.postMessage(msg);
	};

	function addCapture({ method, url, status, text, at }) {
		// Pages refetch the same thing (polling, animations); one entry counts the repeats.
		const same = captures.findIndex(
			(c) => c.method === method && c.url === url && c.text === text
		);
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
		while (stored > MAX_STORED) stored -= captures.shift().text.length;
		send({ type: 'capture', capture });
	}

	function addMissed({ method, url, status, size, at }) {
		const same = missed.find((m) => m.method === method && m.url === url);
		const m = { method, url, status, size, at, count: (same?.count ?? 0) + 1 };
		missed = [...missed.filter((x) => x !== same), m].slice(-KEEP);
		send({ type: 'missed', missed: m });
	}

	window.addEventListener('message', (e) => {
		if (e.source !== window) return;
		if (e.data?.arbitraryUi === 'capture') addCapture(e.data);
		else if (e.data?.arbitraryUi === 'missed') addMissed(e.data);
	});

	chrome.runtime.onConnect.addListener((port) => {
		if (port.name !== WATCH_PORT) return;
		ports.add(port);
		tellHook(true);
		port.postMessage({ type: 'hello', page: location.href, missed });
		for (const capture of captures)
			port.postMessage({ type: 'capture', capture });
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
