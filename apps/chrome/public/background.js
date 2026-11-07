chrome.sidePanel
	.setPanelBehavior({ openPanelOnActionClick: true })
	.catch(console.error);

// Which tabs a side panel watches, written by the panel (capture.ts watchKey). A page's relay.js
// asks as it starts, so a reload the panel asked for is read from its first response. Session
// storage, because this worker sleeps when idle and forgets.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
	const tab = sender.tab?.id;
	if (tab === undefined) return;
	const key = `watch:${tab}`;
	if (msg?.type === 'watched?') {
		chrome.storage.session.get(key).then(
			(r) => reply(!!r[key]),
			() => reply(false)
		);
		return true;
	}
	if (msg?.type === 'unwatch')
		chrome.storage.session.remove(key).catch(() => {});
});
chrome.tabs.onRemoved.addListener((tab) => {
	chrome.storage.session.remove(`watch:${tab}`).catch(() => {});
});

// The worker sleeps when idle, so the side panel polls too (it loads the same script).
importScripts('dev-reload.js');
