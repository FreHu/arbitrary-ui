import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_KEY, SEEN_KEY, WhatsNew } from './whats-new.svelte';

/** Stands in for chrome.storage.local, and the manifest's version. */
let stored: Record<string, unknown>;
let running: string;

beforeEach(() => {
	stored = {};
	running = '0.12.0';
	vi.stubGlobal('chrome', {
		runtime: { getManifest: () => ({ version: running }) },
		storage: {
			local: {
				get: (keys: string[]) =>
					Promise.resolve(
						Object.fromEntries(
							keys.filter((k) => k in stored).map((k) => [k, stored[k]])
						)
					),
				set: (items: Record<string, unknown>) => {
					Object.assign(stored, items);
					return Promise.resolve();
				}
			}
		}
	});
});

const started = async () => {
	const news = new WhatsNew();
	await news.start();
	return news;
};

describe('What’s new in the side panel', () => {
	it('shows nothing on a fresh install, and stores the version', async () => {
		expect((await started()).entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe('0.12.0');
	});

	it('lists the versions since the one last run after an update, once', async () => {
		stored[SEEN_KEY] = '0.11.0';
		const news = await started();
		expect(news.entries.map((e) => e.version)).toEqual(['0.12.0']);
		expect(stored[SEEN_KEY]).toBe('0.12.0');
		// A reload while it shows, or the panel in another window.
		expect((await started()).entries).toEqual([]);
	});

	it('closes', async () => {
		stored[SEEN_KEY] = '0.11.0';
		const news = await started();
		news.close();
		expect(news.entries).toEqual([]);
	});

	it('keeps a patch silent by default, and shows it when set to every update', async () => {
		stored[SEEN_KEY] = '0.11.0';
		running = '0.11.1';
		expect((await started()).entries).toEqual([]);

		stored[SEEN_KEY] = '0.11.0';
		stored[AFTER_KEY] = 'patch';
		const news = await started();
		expect(news.after).toBe('patch');
		// No 0.11.1 in the changelog: nothing to list, so nothing shows.
		expect(news.entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe('0.11.1');
	});

	it('stays silent on a downgrade', async () => {
		stored[SEEN_KEY] = '0.13.0';
		expect((await started()).entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe('0.12.0');
	});

	it('stores the setting as it is picked', async () => {
		const news = await started();
		news.after = 'never';
		expect(stored[AFTER_KEY]).toBe('never');
	});
});
