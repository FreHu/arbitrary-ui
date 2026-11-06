// Runs in the page's own JavaScript context before its scripts, so it sees every fetch and XHR.
// Hands JSON response bodies to relay.js; the page still gets its responses untouched.
(() => {
	const MAX_BYTES = 20 * 1024 * 1024;
	const isJson = (type) => /\bjson\b|\+json/i.test(type ?? '');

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

	const fetch = window.fetch;
	window.fetch = async function (input, init) {
		const res = await fetch.apply(this, arguments);
		try {
			if (isJson(res.headers.get('content-type'))) {
				const method =
					init?.method ?? (input instanceof Request ? input.method : 'GET');
				// A copy, so the page can still read the body.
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
				// Blobs and array buffers aren't read: the page asked for bytes, not JSON text.
				let text;
				if (t === '' || t === 'text') text = this.responseText;
				else if (t === 'json') text = JSON.stringify(this.response);
				post(method, this.responseURL || url, this.status, text);
			} catch {
				// Never break the page over a capture.
			}
		});
		return open.apply(this, arguments);
	};
})();
