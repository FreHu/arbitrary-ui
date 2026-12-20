import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { AFTER_KEY, SEEN_KEY, WhatsNew } from './whats-new.svelte';
import WhatsNewDialog from './WhatsNewDialog.svelte';
import WhatsNewField from './WhatsNewField.svelte';
import '../render/layout.css';

const CHANGELOG = `
## [Unreleased]
- Not out yet.

## [0.12.0] - 2026-12-18
- Pie charts sort their slices.

## [0.11.0] - 2026-12-15
- Formulas draw.
`;

/** Stands in for the host's storage (chrome.storage.local, Orca's), and its manifest's version. */
let stored: Record<string, unknown>;
let running: string;

beforeEach(() => {
	stored = {};
	running = '0.12.0';
});

const whatsNew = () =>
	new WhatsNew({
		storage: {
			get: (key) => Promise.resolve(stored[key]),
			set: (key, value) => Promise.resolve((stored[key] = value))
		},
		running,
		changelog: () => Promise.resolve(CHANGELOG)
	});

const started = async () => {
	const news = whatsNew();
	await news.start();
	return news;
};

describe('What’s new in a host with storage of its own', () => {
	it('shows nothing on a fresh install, and stores the version', async () => {
		expect((await started()).entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe('0.12.0');
	});

	it('lists the versions since the one last shown after an update, once', async () => {
		stored[SEEN_KEY] = '0.11.0';
		const news = await started();
		expect(news.entries.map((e) => e.version)).toEqual(['0.12.0']);
		expect(stored[SEEN_KEY]).toBe('0.12.0');
		// A reload while it shows, or another window or editor.
		expect((await started()).entries).toEqual([]);
	});

	it('keeps a patch silent by default, and shows it when set to every update', async () => {
		stored[SEEN_KEY] = '0.11.0';
		running = '0.11.1';
		expect((await started()).entries).toEqual([]);
		expect(stored[SEEN_KEY]).toBe('0.11.0');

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

	it('shows the dialog while there is something to show, and Close empties it', async () => {
		stored[SEEN_KEY] = '0.11.0';
		const news = await started();
		await render(WhatsNewDialog, { news });
		const dialog = page.getByRole('dialog', { name: "What's new" });
		await expect.element(dialog).toBeVisible();
		await expect
			.element(dialog.getByText('Pie charts sort their slices.'))
			.toBeVisible();
		await dialog.getByRole('button', { name: 'Close' }).click();
		await expect.poll(() => news.entries.length).toBe(0);
		await expect.element(dialog).not.toBeInTheDocument();
	});

	it('stores the setting as it is picked in its field', async () => {
		const news = await started();
		await render(WhatsNewField, {
			get after() {
				return news.after;
			},
			set after(v) {
				news.after = v;
			}
		});
		await page
			.getByRole('combobox', { name: "What's new" })
			.selectOptions('Never');
		await expect.poll(() => stored[AFTER_KEY]).toBe('never');
	});
});
