/** @import { BackgroundMessage, PanelMessage } from '../src/capture' */

// The toolbar button opens the side panel. The click is also what lends the extension the tab
// (activeTab), which the panel's own open-on-click wouldn't, so it is handled here.
chrome.sidePanel
	.setPanelBehavior({ openPanelOnActionClick: false })
	.catch(console.error);
/**
 * Opens the side panel for the tab a click lent the extension, and tells a panel already open
 * that it may read the tab now; none open, nobody listens.
 * @param {chrome.Tab} tab
 */
function openPanelOn(tab) {
	// First, while the click still counts as the person's gesture.
	if (tab.windowId !== undefined)
		chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
	/** @type {PanelMessage} */
	const lent = { type: 'lent', tab: tab.id };
	chrome.runtime.sendMessage(lent).catch(() => {});
}
chrome.action.onClicked.addListener(openPanelOn);

// "Show in Arbitrary UI…" in a page's right-click menu: the selection, or a block the person then
// clicks (pick.js). Like the toolbar button, the click lends the extension the tab and opens the
// panel; pick.js goes in only then, on that tab. The menu lists the item on every web page, but
// nothing runs in a page until it is chosen.
const MENU_ITEM = 'arbitrary-ui-pick';
chrome.runtime.onInstalled.addListener(() => {
	chrome.contextMenus.create(
		{
			id: MENU_ITEM,
			title: 'Show in Arbitrary UI…',
			contexts: ['page', 'selection', 'editable', 'link'],
			documentUrlPatterns: ['https://*/*', 'http://*/*']
		},
		() => void chrome.runtime.lastError
	);
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
	if (info.menuItemId !== MENU_ITEM || tab?.id === undefined) return;
	openPanelOn(tab);
	const target = { tabId: tab.id };
	// relay.js first, for pick.js to hand its block to; hook.js as the toolbar button's panel puts
	// it in, so the panel lists the page's responses too.
	chrome.scripting
		.executeScript({ target, files: ['relay.js'] })
		.then(() =>
			chrome.scripting.executeScript({
				target,
				files: ['hook.js'],
				world: 'MAIN'
			})
		)
		.then(() => chrome.scripting.executeScript({ target, files: ['pick.js'] }))
		.catch(console.error);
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
