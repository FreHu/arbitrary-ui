// Keeps this tab's recent captures from hook.js and serves them to the side panel:
// all of them when the panel opens, each new one as it arrives.
(() => {
	const KEEP = 40;
	const captures = [];
	let next = 0;

	window.addEventListener('message', (e) => {
		if (e.source !== window || e.data?.arbitraryUi !== 'capture') return;
		const { method, url, status, text, at } = e.data;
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
		// No listener (panel closed) is fine.
		chrome.runtime.sendMessage({ type: 'capture', capture }).catch(() => {});
	});

	chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
		if (msg?.type === 'list') reply({ page: location.href, captures });
	});
})();
