chrome.sidePanel
	.setPanelBehavior({ openPanelOnActionClick: true })
	.catch(console.error);

// The worker sleeps when idle, so the side panel polls too (it loads the same script).
importScripts('dev-reload.js');
