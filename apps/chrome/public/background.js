chrome.sidePanel
	.setPanelBehavior({ openPanelOnActionClick: true })
	.catch(console.error);

// Which tabs a side panel watches, written by the panel (capture.ts watchKey). A page's relay.js
// asks as it starts, so a reload the panel asked for is read from its first response. Session
// storage, because this worker sleeps when idle and forgets.
/** @param {number} id The key capture.ts's watchKey builds; capture.spec.ts checks they agree. */
const watchKey = (id) => `watch:${id}`;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
	const tab = sender.tab?.id;
	if (tab === undefined) return undefined;
	const key = watchKey(tab);
	const msg = /** @type {import('../src/capture').BackgroundMessage} */ (
		message
	);
	if (msg?.type === 'watched?') {
		chrome.storage.session.get(key).then(
			(r) => reply(!!r[key]),
			() => reply(false)
		);
		return true;
	}
	if (msg?.type === 'unwatch')
		chrome.storage.session.remove(key).catch(() => {});
	return undefined;
});
chrome.tabs.onRemoved.addListener((tab) => {
	chrome.storage.session.remove(watchKey(tab)).catch(() => {});
});

// The worker sleeps when idle, so the side panel polls too (it loads the same script).
importScripts('dev-reload.js');
