import { beforeEach, expect, it, vi } from 'vitest';
import { SEEN_KEY } from '@arbitrary-ui/viewer/changelog/whats-new.svelte.ts';
import { whatsNewInPanel } from './whats-new';

/** Stands in for chrome.storage.local and the manifest. */
let stored: Record<string, unknown>;

beforeEach(() => {
	stored = {};
	vi.stubGlobal('chrome', {
		runtime: { getManifest: () => ({ version: '0.12.0' }) },
		storage: {
			local: {
				get: (key: string) =>
					Promise.resolve(key in stored ? { [key]: stored[key] } : {}),
				set: (items: Record<string, unknown>) =>
					Promise.resolve(void Object.assign(stored, items))
			}
		}
	});
});

it('keeps the version in chrome.storage.local, and shows the packed changelog after an update', async () => {
	const fresh = whatsNewInPanel();
	await fresh.start();
	expect(fresh.entries).toEqual([]);
	expect(stored[SEEN_KEY]).toBe('0.12.0');

	stored[SEEN_KEY] = '0.11.0';
	const updated = whatsNewInPanel();
	await updated.start();
	expect(updated.entries.map((e) => e.version)).toEqual(['0.12.0']);
});
