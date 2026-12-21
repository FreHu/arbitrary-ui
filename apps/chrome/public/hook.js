// Runs in the page's own JavaScript context and sees every fetch and XHR from then on: before the
// page's scripts on a site the person granted, from the click on the toolbar button otherwise.
// While a side panel watches the tab, hands JSON and XML response bodies to relay.js; otherwise only what
// was loaded, without reading the body again. The page still gets its responses untouched.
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
	/** Mirrors capture.ts's CAPTURED_TYPE: JSON, and XML that is data. */
	const CAPTURED_TYPE =
		/\bjson\b|\+json|\btoml\b|^(?:application|text)\/(?:xml|(?!xhtml\+|svg\+)[\w.-]+\+xml)\s*(?:;|$)/i;
	/** @param {string | null | undefined} type */
	const isCaptured = (type) => CAPTURED_TYPE.test(type ?? '');

	/**
	 * Tells whether a panel watches; unknown until relay.js says, and bodies are read meanwhile, as a panel may be waiting for them.
	 * @type {boolean | undefined}
	 */
	let watching;
	window.addEventListener('message', (e) => {
		/** @type {import('../src/capture').PageMessage | undefined} */
		const data = e.data;
		if (e.source === window && data?.arbitraryUi === 'watch')
			watching = !!data.on;
	});
	setTimeout(() => (watching ??= false), UNANSWERED_MS);
	const reading = () => watching !== false;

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
						.then((t) => post(method, res.url, res.status, t, type))
						.catch(() => {});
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
				const asText = t === '' || t === 'text';
				/** @type {ArrayBuffer | Blob | undefined} */
				const bytes =
					t === 'arraybuffer' || t === 'blob' ? this.response : undefined;
				const byteSize = bytes instanceof Blob ? bytes.size : bytes?.byteLength;
				if (!reading()) {
					// The page holds the body already: its length costs nothing.
					postMissed(
						method,
						this.responseURL || url,
						this.status,
						asText ? this.responseText.length : byteSize
					);
					return;
				}
				// Bytes with a JSON or XML type are that text: read them, unless too large to.
				if (bytes && byteSize !== undefined) {
					if (byteSize > MAX_BYTES)
						return postMissed(
							method,
							this.responseURL || url,
							this.status,
							byteSize,
							'tooLarge'
						);
					const decoded =
						bytes instanceof Blob
							? bytes.text()
							: Promise.resolve(new TextDecoder().decode(bytes));
					decoded
						.then((text) =>
							post(method, this.responseURL || url, this.status, text, type)
						)
						.catch(() => {});
					return;
				}
				let text;
				if (asText) text = this.responseText;
				else if (t === 'json') text = JSON.stringify(this.response);
				else if (t === 'document' && this.responseXML)
					text = new XMLSerializer().serializeToString(this.responseXML);
				post(method, this.responseURL || url, this.status, text, type);
			} catch {
				// Never break the page over a capture.
			}
		});
		return Reflect.apply(open, this, arguments);
	};
})();
