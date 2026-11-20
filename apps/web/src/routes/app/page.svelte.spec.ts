import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import Page from './+page.svelte';

/*
 * The app page as a whole: what opens replaces what showed, and nothing of the document before
 * stays behind (its banners, its name, its file).
 */

const testAddress = location.href;

afterEach(async () => {
	history.replaceState(null, '', testAddress);
	localStorage.clear();
	for (const e of await listEntries()) await deleteEntry(e.id);
	Reflect.deleteProperty(window, 'opener');
});

/** Opens the app at `query` added to the address, as a fresh visit. */
async function openApp(query: Record<string, string> = {}) {
	const url = new URL(testAddress);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	history.replaceState(null, '', url);
	localStorage.clear();
	await page.viewport(1400, 1000);
	await render(Page);
}

/** Moves to `query` with the browser's Back or Forward, as a link the app wrote would. */
function goBackTo(query: Record<string, string>) {
	const url = new URL(testAddress);
	for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
	history.pushState(null, '', url);
	dispatchEvent(new PopStateEvent('popstate'));
}

/** Returns the name the page carries for print and export, rendered whether shown or not. */
const printedName = () =>
	document.querySelector('header.printed h1')?.textContent ?? '';

/** Opens `files` with Open files…. */
function openFiles(files: Record<string, string>) {
	const input = document.querySelector<HTMLInputElement>('input.file-input')!;
	const list = new DataTransfer();
	for (const [name, text] of Object.entries(files))
		list.items.add(new File([text], name, { type: 'application/json' }));
	input.files = list.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}

const skipped = () => page.getByText(/^Skipped/);

const ORDERS = 'Orders';

describe('what opens replaces what showed', { timeout: 60_000 }, () => {
	it('an example after files opened together: its name, and no word about a file skipped among them', async () => {
		await openApp({ example: 'orders' });
		await expect.poll(printedName).toBe(ORDERS);
		openFiles({
			'a.json': '{"x":1}',
			'b.json': '{"x":2}',
			'bad.json': '{'
		});
		await expect.poll(printedName).toBe('a + b + bad');
		await expect.element(skipped()).toBeVisible();
		goBackTo({ example: 'orders' });
		await expect.poll(printedName).toBe(ORDERS);
		await expect.element(skipped()).not.toBeInTheDocument();
	});

	it('a file in a remembered folder, then files picked: the folder’s file is no longer the open one', async () => {
		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle('page-spec', { create: true });
		const h = await dir.getFileHandle('cities.json', { create: true });
		const w = await h.createWritable();
		await w.write('[{"city":"Brno"}]');
		await w.close();
		await putEntry({
			id: 'f',
			kind: 'folder',
			name: 'page-spec',
			handle: dir,
			openedAt: 1
		});
		await openApp({ folder: 'page-spec', file: 'cities.json' });
		await expect.poll(printedName).toBe('cities.json');
		await expect.poll(() => location.search).toContain('file=cities.json');
		openFiles({ 'a.json': '{"x":1}' });
		await expect.poll(printedName).toBe('a');
		await expect.poll(() => location.search).not.toContain('file=');
		expect(localStorage.getItem('arbitrary-ui:current')).toBeNull();
	});

	it('what the browser extension hands over, after files picked: named by none of them', async () => {
		Object.defineProperty(window, 'opener', {
			value: { postMessage: () => {} },
			configurable: true
		});
		await openApp({ from: 'extension' });
		openFiles({ 'a.json': '{"x":1}', 'b.json': '{"x":2}' });
		await expect.poll(printedName).toBe('a + b');
		dispatchEvent(
			new MessageEvent('message', {
				origin: 'chrome-extension://test',
				data: {
					type: 'arbitrary-ui:open',
					text: '{"site":"handed-over"}',
					source: 'https://example.com/api'
				}
			})
		);
		await expect.element(page.getByText('handed-over')).toBeVisible();
		expect(printedName()).toBe('Arbitrary UI');
	});
});
