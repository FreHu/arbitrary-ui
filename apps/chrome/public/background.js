/** @import { BackgroundMessage, PanelMessage } from '../src/capture' */

// The toolbar button opens the side panel. The click is also what lends the extension the tab
// (activeTab), which the panel's own open-on-click wouldn't, so it is handled here.
chrome.sidePanel
	.setPanelBehavior({ openPanelOnActionClick: false })
	.catch(console.error);
chrome.action.onClicked.addListener((tab) => {
	// First, while the click still counts as the user's gesture.
	if (tab.windowId !== undefined)
		chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
	// A panel already open learns that it may read this tab now; none open, nobody listens.
	/** @type {PanelMessage} */
	const lent = { type: 'lent', tab: tab.id };
	chrome.runtime.sendMessage(lent).catch(() => {});
});

// The page scripts run by themselves, from a page's first response, only on the sites the person
// granted: registered for exactly those, again whenever the grants change.
const PAGE_SCRIPTS = /** @type {const} */ ([
	{
		id: 'hook',
		js: ['hook.js'],
		world: 'MAIN'
	},
	{
		id: 'relay',
		js: ['relay.js'],
		world: 'ISOLATED'
	}
]);
async function registerForGrantedSites() {
	const { origins = [] } = await chrome.permissions.getAll();
	const registered = await chrome.scripting.getRegisteredContentScripts();
	if (!origins.length) {
		if (registered.length) await chrome.scripting.unregisterContentScripts();
		return;
	}
	const scripts = PAGE_SCRIPTS.map((s) => ({
		...s,
		js: [...s.js],
		matches: origins,
		runAt: /** @type {const} */ ('document_start')
	}));
	if (registered.length) await chrome.scripting.updateContentScripts(scripts);
	else await chrome.scripting.registerContentScripts(scripts);
}
const register = () => void registerForGrantedSites().catch(console.error);
chrome.runtime.onInstalled.addListener(register);
chrome.runtime.onStartup.addListener(register);
chrome.permissions.onAdded.addListener(register);
chrome.permissions.onRemoved.addListener(register);

// Records which tabs a side panel watches, written by the panel (capture.ts watchKey). A page's relay.js
// asks as it starts, so a reload the panel asked for is read from its first response. Session
// storage, because this worker sleeps when idle and forgets.
/** @param {number} id The key capture.ts's watchKey builds; capture.spec.ts checks they agree. */
const watchKey = (id) => `watch:${id}`;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
	const tab = sender.tab?.id;
	if (tab === undefined) return undefined;
	const key = watchKey(tab);
	const msg = /** @type {BackgroundMessage} */ (message);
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
