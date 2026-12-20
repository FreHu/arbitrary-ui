// Shows What's new in the side panel after the extension updated, inside the panel rather than as a
// notification (viewer's changelog/whats-new.svelte.ts). The version last shown (or installed) and
// the setting live in chrome.storage.local, shared by every window and kept across restarts.
import { WhatsNew } from '@arbitrary-ui/viewer/changelog/whats-new.svelte.ts';

export const whatsNewInPanel = () =>
	new WhatsNew({
		storage: {
			get: async (key) => (await chrome.storage.local.get(key))[key],
			set: (key, value) => chrome.storage.local.set({ [key]: value })
		},
		running: chrome.runtime.getManifest().version,
		changelog: async () => (await import('../../../CHANGELOG.md?raw')).default
	});
