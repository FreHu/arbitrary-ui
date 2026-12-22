// Runs in the page's own JavaScript context and sees every fetch and XHR from then on: before the
// page's scripts on a site the person granted, from the click on the toolbar button otherwise.
// While a side panel watches the tab, hands the bodies of data responses to relay.js; otherwise only what
// was loaded, without reading the body. The page still gets its responses untouched.
// Its messages are PageMessage in src/capture.ts; `npm run check` holds this file to it.
(() => {
	// Put in a second time (a click on a site that is granted too), it would wrap its own wrappers.
	const HERE = Symbol.for('arbitrary-ui.hook');
	const marks = /** @type {Record<symbol, boolean>} */ (
		/** @type {unknown} */ (window)
	);
	if (marks[HERE]) return;
	marks[HERE] = true;

	const MAX_BYTES = 20 * 1024 * 1024;
	/** relay.js answers at once; without it (the extension reloaded) nothing would ever read them. */
	const UNANSWERED_MS = 3000;
	/** Mirrors capture.ts's CAPTURED_TYPE: JSON, TOML, CSV, and XML that is data. */
	const CAPTURED_TYPE =
		/\bjson\b|\+json|\btoml\b|\bcsv\b|\btab-separated-values\b|^(?:application|text)\/(?:xml|(?!xhtml\+|svg\+)[\w.-]+\+xml)\s*(?:;|$)/i;
	/** @param {string | null | undefined} type */
	const isCaptured = (type) => CAPTURED_TYPE.test(type ?? '');

	/**
	 * Tells whether a panel watches; unknown until relay.js says. A response that loads before waits for
	 * the answer unread.
	 * @type {boolean | undefined}
	 */
	let watching;
	/** @type {(() => void)[]} */
	const waiting = [];
	/** @param {boolean} on */
	function setWatching(on) {
		watching = on;
		for (const then of waiting.splice(0)) then();
	}
	/**
	 * Runs one of the two: `read` when a panel watches, `pass` when none does. At once when that is known.
	 * @param {() => void} read
	 * @param {() => void} pass
	 */
	function ifWatching(read, pass) {
		if (watching === undefined)
			waiting.push(() => {
				try {
					ifWatching(read, pass);
				} catch {
					// One response that can't be read doesn't keep the others waiting.
				}
			});
		else if (watching) read();
		else pass();
	}
	window.addEventListener('message', (e) => {
		/** @type {import('../src/capture').PageMessage | undefined} */
		const data = e.data;
		if (e.source === window && data?.arbitraryUi === 'watch')
			setWatching(!!data.on);
	});
	setTimeout(() => {
		if (watching === undefined) setWatching(false);
	}, UNANSWERED_MS);

	/**
	 * Decodes bytes in the charset their content type names, else as UTF-8.
	 * @param {ArrayBuffer} bytes
	 * @param {string | null} type
	 */
	function decode(bytes, type) {
		const charset = /\bcharset\s*=\s*"?([\w.:-]+)/i.exec(type ?? '')?.[1];
		try {
			return new TextDecoder(charset).decode(bytes);
		} catch {
			return new TextDecoder().decode(bytes);
		}
	}

	/** @param {import('../src/capture').PageMessage} msg */
	const postToRelay = (msg) => window.postMessage(msg, location.origin);

	/**
	 * @param {string} method
	 * @param {string | URL} url
	 * @param {number} status
	 * @param {string | undefined} text
	 * @param {string | null} type its content type
	 */
	function post(method, url, status, text, type) {
		// Listed as missed, with why, rather than dropped unseen.
		if (text === undefined)
			return postMissed(method, url, status, undefined, 'notText');
		if (text.length > MAX_BYTES)
			return postMissed(method, url, status, text.length, 'tooLarge');
		if (!text) return;
		postToRelay({
			arbitraryUi: 'capture',
			method: String(method).toUpperCase(),
			url: String(url),
			status,
			text,
			at: Date.now(),
			...(type && { type })
		});
	}

	/**
	 * @param {string} method
	 * @param {string | URL} url
	 * @param {number} status
	 * @param {number | undefined} size
	 * @param {import('../src/capture').MissedWhy} [why]
	 */
	function postMissed(method, url, status, size, why) {
		postToRelay({
			arbitraryUi: 'missed',
			method: String(method).toUpperCase(),
			url: String(url),
			status,
			size: size || undefined,
			at: Date.now(),
			...(why && { why })
		});
	}

	const fetch = window.fetch;
	/**
	 * @this {unknown}
	 * @param {RequestInfo | URL} input
	 * @param {RequestInit} [init]
	 */
	window.fetch = async function (input, init) {
		/** @type {Response} */
		const res = await Reflect.apply(fetch, this, arguments);
		try {
			const type = res.headers.get('content-type');
			if (isCaptured(type)) {
				const method =
					init?.method ?? (input instanceof Request ? input.method : 'GET');
				const missed = () =>
					postMissed(
						method,
						res.url,
						res.status,
						Number(res.headers.get('content-length'))
					);
				if (watching === false) missed();
				else {
					// Cloned now, so the page can still read the body, and read only once a panel watches.
					const own = res.clone();
					ifWatching(
						() =>
							void own
								.arrayBuffer()
								.then((bytes) =>
									post(method, res.url, res.status, decode(bytes, type), type)
								)
								.catch(() => {}),
						() => {
							own.body?.cancel().catch(() => {});
							missed();
						}
					);
				}
			}
		} catch {
			// Never break the page over a capture.
		}
		return res;
	};

	const open = XMLHttpRequest.prototype.open;
	/**
	 * @this {XMLHttpRequest}
	 * @param {string} method
	 * @param {string | URL} url
	 */
	XMLHttpRequest.prototype.open = function (method, url) {
		this.addEventListener('load', () => {
			try {
				const type = this.getResponseHeader('content-type');
				if (!isCaptured(type)) return;
				const t = this.responseType;
				// Held by reference, not copied: the page may open this request again before the answer comes.
				const { status } = this;
				const from = this.responseURL || url;
				const body =
					t === '' || t === 'text' ? this.responseText : this.response;
				const byteSize = body instanceof Blob ? body.size : body?.byteLength;
				const missed = () =>
					postMissed(
						method,
						from,
						status,
						typeof body === 'string' ? body.length : byteSize
					);
				// Text and blobs never change. The page may change anything else it was given while the answer
				// is out, and what is read then would not be what was sent.
				const fixed = typeof body === 'string' || body instanceof Blob;
				if (watching === undefined && !fixed) return missed();
				ifWatching(() => {
					// Bytes with a data type are that text: read them, unless too large to.
					if (byteSize !== undefined) {
						if (byteSize > MAX_BYTES)
							return postMissed(method, from, status, byteSize, 'tooLarge');
						const bytes =
							body instanceof Blob ? body.arrayBuffer() : Promise.resolve(body);
						bytes
							.then((b) => post(method, from, status, decode(b, type), type))
							.catch(() => {});
						return;
					}
					let text;
					if (typeof body === 'string' && t !== 'json') text = body;
					else if (t === 'json') text = JSON.stringify(body);
					else if (t === 'document' && this.responseXML)
						text = new XMLSerializer().serializeToString(this.responseXML);
					post(method, from, status, text, type);
				}, missed);
			} catch {
				// Never break the page over a capture.
			}
		});
		return Reflect.apply(open, this, arguments);
	};
})();
