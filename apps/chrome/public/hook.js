// Runs in the page's own JavaScript context before its scripts, so it sees every fetch and XHR.
// While a side panel watches the tab, hands JSON response bodies to relay.js; otherwise only what
// was loaded, without reading the body again. The page still gets its responses untouched.
(() => {
	const MAX_BYTES = 20 * 1024 * 1024;
	/** relay.js answers at once; without it (the extension reloaded) nothing would ever read them. */
	const UNANSWERED_MS = 3000;
	const isJson = (type) => /\bjson\b|\+json/i.test(type ?? '');

	// Unknown until relay.js says: bodies are read meanwhile, as a panel may be waiting for them.
	let watching;
	window.addEventListener('message', (e) => {
		if (e.source === window && e.data?.arbitraryUi === 'watch')
			watching = !!e.data.on;
	});
	setTimeout(() => (watching ??= false), UNANSWERED_MS);
	const reading = () => watching !== false;

	function post(method, url, status, text) {
		if (!text || text.length > MAX_BYTES) return;
		window.postMessage(
			{
				arbitraryUi: 'capture',
				method: String(method).toUpperCase(),
				url: String(url),
				status,
				text,
				at: Date.now()
			},
			location.origin
		);
	}

	function postMissed(method, url, status, size) {
		window.postMessage(
			{
				arbitraryUi: 'missed',
				method: String(method).toUpperCase(),
				url: String(url),
				status,
				size: size || undefined,
				at: Date.now()
			},
			location.origin
		);
	}

	const fetch = window.fetch;
	window.fetch = async function (input, init) {
		const res = await fetch.apply(this, arguments);
		try {
			if (isJson(res.headers.get('content-type'))) {
				const method =
					init?.method ?? (input instanceof Request ? input.method : 'GET');
				if (!reading())
					postMissed(
						method,
						res.url,
						res.status,
						Number(res.headers.get('content-length'))
					);
				// A copy, so the page can still read the body.
				else
					res
						.clone()
						.text()
						.then((t) => post(method, res.url, res.status, t))
						.catch(() => {});
			}
		} catch {
			// Never break the page over a capture.
		}
		return res;
	};

	const open = XMLHttpRequest.prototype.open;
	XMLHttpRequest.prototype.open = function (method, url) {
		this.addEventListener('load', () => {
			try {
				if (!isJson(this.getResponseHeader('content-type'))) return;
				const t = this.responseType;
				const asText = t === '' || t === 'text';
				if (!reading()) {
					// The page holds the text already: its length costs nothing.
					postMissed(
						method,
						this.responseURL || url,
						this.status,
						asText ? this.responseText.length : undefined
					);
					return;
				}
				// Blobs and array buffers aren't read: the page asked for bytes, not JSON text.
				let text;
				if (asText) text = this.responseText;
				else if (t === 'json') text = JSON.stringify(this.response);
				post(method, this.responseURL || url, this.status, text);
			} catch {
				// Never break the page over a capture.
			}
		});
		return open.apply(this, arguments);
	};
})();
