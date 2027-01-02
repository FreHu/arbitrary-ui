import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi
} from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { flushSync, mount, unmount } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { builtInTheme } from '@arbitrary-ui/viewer/themes/index';
import { settled, table } from '@arbitrary-ui/viewer/render/table-testing';
import DevtoolsPanel from './DevtoolsPanel.svelte';
import './panel.css';

/** Describes a request as DevTools' network log hands it over. */
interface Entry {
	startedDateTime: string;
	request: { method: string; url: string };
	response: { status: number; content: { mimeType: string } };
	body: string;
	encoding?: string;
}

const orders: Entry = {
	startedDateTime: '2026-10-27T10:00:00.000Z',
	request: { method: 'GET', url: 'https://shop.test/api/orders' },
	response: { status: 200, content: { mimeType: 'application/json' } },
	body: JSON.stringify({
		items: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, total: i * 10 }))
	})
};
const logo: Entry = {
	startedDateTime: '2026-10-27T10:00:00.100Z',
	request: { method: 'GET', url: 'https://shop.test/logo.png' },
	response: { status: 200, content: { mimeType: 'image/png' } },
	body: 'iVBORw0KGgo=',
	encoding: 'base64'
};

/** Stubs the chrome.devtools the panel uses, with the log given and its events fired from here. */
function devtools(log: Entry[]) {
	const listeners = {
		finished: [] as ((r: unknown) => void)[],
		navigated: [] as ((url: string) => void)[]
	};
	const asRequest = (e: Entry) => ({
		...e,
		getContent: (cb: (c: string, enc: string) => void) =>
			setTimeout(() => cb(e.body, e.encoding ?? ''), 0)
	});
	const event = <F>(list: F[]) => ({
		addListener: (f: F) => list.push(f),
		removeListener: (f: F) => list.splice(list.indexOf(f), 1)
	});
	vi.stubGlobal('chrome', {
		devtools: {
			network: {
				getHAR: (cb: (har: unknown) => void) =>
					cb({ entries: log.map(asRequest) }),
				onRequestFinished: event(listeners.finished),
				onNavigated: event(listeners.navigated)
			},
			inspectedWindow: {
				tabId: 1,
				eval: (_: string, cb: (r: string) => void) =>
					cb('https://shop.test/admin')
			},
			panels: { themeName: 'light' }
		}
	});
	return {
		finished: (e: Entry) => listeners.finished.forEach((f) => f(asRequest(e))),
		navigated: (url: string) => listeners.navigated.forEach((f) => f(url))
	};
}

const entries = () => [
	...document.querySelectorAll<HTMLElement>(
		`[aria-label="${t('extension.captured')}"] button`
	)
];
/** Lists the captured responses, a line each, as read: the URL's last part is set apart from the rest. */
const list = () =>
	entries().map((b) =>
		b.textContent.replace(/\s+/g, ' ').replace('/ ', '/').trim()
	);

beforeEach(() => page.viewport(700, 800));

/**
 * Mounts the panel once for the tests of a describe (vitest-browser-svelte's render is gone
 * after each test), on a log that `devtools` stubs until the describe ends.
 */
function sharedPanel(log: Entry[]) {
	let net!: ReturnType<typeof devtools>;
	let done = () => {};
	beforeAll(() => {
		net = devtools(log);
		const target = document.body.appendChild(document.createElement('div'));
		const panel = mount(DevtoolsPanel, { target });
		flushSync();
		done = () => {
			unmount(panel);
			target.remove();
		};
	});
	afterAll(() => {
		done();
		vi.unstubAllGlobals();
	});
	return { net: () => net };
}

describe('the DevTools panel', () => {
	afterEach(() => vi.unstubAllGlobals());

	it("lists the network log's JSON, not its images", async () => {
		devtools([orders, logo]);
		await render(DevtoolsPanel);
		await expect.poll(list).toHaveLength(1);
		// The inspected page's own site goes without saying.
		expect(list()[0]).toBe(
			`GET /api/orders ${t('common.itemCount', { count: 12, n: '12' })} · 255 B`
		);
	});

	it('tells a screen reader nothing when the page loads the same response again', async () => {
		const net = devtools([orders]);
		await render(DevtoolsPanel);
		await expect.poll(() => table()).toBeTruthy();
		net.finished({ ...orders, startedDateTime: '2026-10-27T10:00:05.000Z' });
		await expect.poll(() => list()[0]).toContain('×2');
		await settled();
		expect(document.querySelector('.au-table-said')?.textContent?.trim()).toBe(
			''
		);
	});

	it('shows the response in the theme picked in the display settings, and keeps it for the next panel', async () => {
		devtools([orders]);
		const panel = await render(DevtoolsPanel);
		await expect.poll(() => document.querySelector('.au-root')).toBeTruthy();
		await userEvent.click(
			page.getByRole('button', { name: t('app.displaySettings') })
		);
		await page
			.getByRole('combobox', { name: t('app.theme') })
			.selectOptions(builtInTheme('color-blind-safe')!.id);
		// The theme's CSS reaches the page re-serialized (cssForPage), so its comments are gone:
		// look for a color only Color-blind safe uses.
		const themed = () =>
			document.querySelector('style[data-arbitrary-ui="theme"]')?.textContent;
		await expect.poll(themed).toContain('#f8fafe');
		await panel.unmount();
		await render(DevtoolsPanel);
		await expect.poll(themed).toContain('#f8fafe');
		localStorage.removeItem('arbitrary-ui:look');
	});
});

describe('the DevTools panel as responses come in', () => {
	const { net } = sharedPanel([orders]);

	it('takes a response once when it comes both from the log and as it finishes, and counts a repeat', async () => {
		await expect.poll(list).toHaveLength(1);
		net().finished(orders);
		net().finished({ ...orders, startedDateTime: '2026-10-27T10:00:05.000Z' });
		await expect.poll(() => list()[0]).toContain('×2');
		expect(list()).toHaveLength(1);
	});

	// After the test above, which leaves the one response counted twice.
	it('starts afresh when the inspected page navigates', async () => {
		await expect.poll(list).toHaveLength(1);
		net().navigated('https://shop.test/other');
		await expect.poll(list).toHaveLength(0);
		// A response the page loaded before navigating isn't taken for a repeat after.
		net().finished(orders);
		await expect.poll(list).toHaveLength(1);
		expect(list()[0]).not.toContain('×');
	});
});

describe('the DevTools panel with a response from another site', () => {
	const { net } = sharedPanel([orders]);

	it('reads a body DevTools hands over as base64, and shows the one picked', async () => {
		net().finished({
			startedDateTime: '2026-10-27T10:00:06.000Z',
			request: { method: 'POST', url: 'https://api.other.test/me/účty' },
			response: { status: 200, content: { mimeType: 'application/json' } },
			body: btoa('{"name":"Dana Novak","role":"admin"}'),
			encoding: 'base64'
		});
		await expect.poll(list).toHaveLength(2);
		await userEvent.click(
			entries()[list().findIndex((l) => l.includes('api.other.test/me'))]
		);
		await expect
			.poll(() => document.querySelector('.au-root')?.textContent)
			.toContain('Dana Novak');
	});

	// After the test above, which adds the other site's response.
	it('filters by URL words, and says when nothing matches', async () => {
		const filter = page.getByRole('searchbox', { name: t('extension.filter') });
		await filter.fill('post other');
		await expect.poll(list).toHaveLength(1);
		expect(list()[0]).toContain('api.other.test/me');
		await filter.fill('UCTY');
		await expect.poll(list).toHaveLength(1);
		await filter.fill('nothing');
		await expect.poll(list).toHaveLength(0);
	});
});
