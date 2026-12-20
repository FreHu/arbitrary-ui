import { describe, expect, it } from 'vitest';
import {
	AFTER_KEY,
	SEEN_KEY
} from '@arbitrary-ui/viewer/changelog/whats-new.svelte.ts';
import { version } from '../plugin-source.json';
import { whatsNewInEditor, type HostCall } from './whats-new';

/** Stands in for Orca's host: the plugin's storage, as `storage.get` and `storage.set` answer. */
function host(stored: Record<string, unknown>): HostCall {
	return (method, params) => {
		const { key, value } = params as { key: string; value?: unknown };
		if (method === 'storage.get')
			return Promise.resolve({ value: stored[key] });
		if (method === 'storage.set') return Promise.resolve((stored[key] = value));
		return Promise.reject(new Error(`no ${method}`));
	};
}

describe('What’s new in the Orca editor', () => {
	it('runs as the manifest’s version, and keeps it in the plugin’s storage on a fresh install', async () => {
		const stored: Record<string, unknown> = {};
		const news = whatsNewInEditor(host(stored));
		await news.start();
		expect(news.entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe(version);
	});

	it('lists the packed changelog’s versions after an update, then nothing for the next editor', async () => {
		const stored: Record<string, unknown> = { [SEEN_KEY]: '0.0.1' };
		const news = whatsNewInEditor(host(stored));
		await news.start();
		expect(news.entries[0]?.version).toBe(version);
		expect(stored[SEEN_KEY]).toBe(version);
		const next = whatsNewInEditor(host(stored));
		await next.start();
		expect(next.entries).toEqual([]);
	});

	it('reads the setting from the plugin’s storage, and shows nothing when Orca refuses it', async () => {
		const stored: Record<string, unknown> = {
			[SEEN_KEY]: '0.0.1',
			[AFTER_KEY]: 'never'
		};
		const news = whatsNewInEditor(host(stored));
		await news.start();
		expect(news.after).toBe('never');
		expect(news.entries).toEqual([]);

		const refused = whatsNewInEditor(() => Promise.reject(new Error('denied')));
		await expect(refused.start()).rejects.toThrow('denied');
		expect(refused.entries).toEqual([]);
	});
});
