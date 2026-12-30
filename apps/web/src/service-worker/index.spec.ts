// Runs the real service worker against stand-ins for the browser: its caches, the network and the
// build's list of files.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ version: 'new' }));
// The build's list of static files, taken from the folder itself: names only, nothing is loaded.
vi.mock('$app/manifest', () => ({
	assets: Object.keys(import.meta.glob('../../static/**')).map((file) => ({
		path: file.slice('../../static/'.length)
	})),
	immutable: []
}));

const ORIGIN = 'https://ui.test';
/** Sets how long the worker waits for the app's page. */
const LIMIT = 1000;

type Answer = (e: {
	request: { method: string; url: string; mode: string };
	respondWith: (r: Promise<Response>) => void;
}) => void;

/** Holds each cache's answers by path, oldest cache first, as CacheStorage searches them. */
let stored: Map<string, Map<string, string>>;
let onFetch: Answer;
let onInstall: (e: { waitUntil: (p: Promise<unknown>) => void }) => void;
/** Lists what the worker put in its cache on install. */
let added: string[];
let network: PromiseWithResolvers<Response>;

beforeEach(async () => {
	vi.useFakeTimers();
	vi.resetModules();
	stored = new Map();
	network = Promise.withResolvers<Response>();
	vi.stubGlobal('self', {
		location: { origin: ORIGIN },
		registration: { scope: `${ORIGIN}/` },
		addEventListener: (type: string, listener: never) => {
			if (type === 'fetch') onFetch = listener;
			if (type === 'install') onInstall = listener;
		}
	});
	vi.stubGlobal('caches', {
		open: async () => ({
			addAll: async (paths: string[]) => void (added = paths)
		}),
		match: async (path: string, options?: { cacheName?: string }) => {
			for (const [name, files] of stored) {
				if (options?.cacheName && name !== options.cacheName) continue;
				const body = files.get(path);
				if (body !== undefined) return new Response(body);
			}
			return undefined;
		}
	});
	vi.stubGlobal('fetch', () => network.promise);
	await import('./index');
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const keep = (build: string) =>
	stored.set(
		`arbitrary-ui-${build}`,
		new Map([
			['/app', `${build} app`],
			['/icon.svg', `${build} icon`]
		])
	);

/** Sends the worker a request, and tells what it has answered so far. */
function ask(path: string, mode = 'navigate') {
	const got: { text?: string; failed?: boolean } = {};
	onFetch({
		request: { method: 'GET', url: ORIGIN + path, mode },
		// An error response and a rejected promise both fail the request in a browser.
		respondWith: (r) => {
			r.then(
				async (res) => {
					if (res.type === 'error') got.failed = true;
					else got.text = await res.text();
				},
				() => (got.failed = true)
			);
		}
	});
	return got;
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const answer = (status = 200) =>
	network.resolve(new Response('from the network', { status }));

describe('a visit to the app', () => {
	beforeEach(() => keep('new'));

	it('gets the network’s page when it comes in time', async () => {
		const got = ask('/app');
		await pass(LIMIT - 1);
		expect(got.text).toBeUndefined();
		answer();
		await pass(0);
		expect(got.text).toBe('from the network');
	});

	it('gets the kept page once the network has had its time', async () => {
		const got = ask('/app');
		await pass(LIMIT - 1);
		expect(got.text).toBeUndefined();
		await pass(1);
		expect(got.text).toBe('new app');
	});

	it('keeps the kept page when the network answers late', async () => {
		const got = ask('/app');
		await pass(LIMIT);
		answer();
		await pass(0);
		expect(got.text).toBe('new app');
	});

	it('gets the kept page when the network fails, without waiting', async () => {
		const got = ask('/app');
		network.reject(new TypeError('offline'));
		await pass(0);
		expect(got.text).toBe('new app');
	});

	it('gets the server’s error when that comes in time', async () => {
		const got = ask('/app');
		answer(503);
		await pass(0);
		expect(got.text).toBe('from the network');
	});

	it('gets the kept page at an address with a query too', async () => {
		const got = ask('/app?example=orders');
		await pass(LIMIT);
		expect(got.text).toBe('new app');
	});
});

describe('with no page kept', () => {
	it('the app waits for the network', async () => {
		const got = ask('/app');
		await pass(LIMIT * 10);
		expect(got).toEqual({});
		answer();
		await pass(0);
		expect(got.text).toBe('from the network');
	});

	it('the app fails as the network does', async () => {
		const got = ask('/app');
		await pass(LIMIT);
		network.reject(new TypeError('offline'));
		await pass(0);
		expect(got.failed).toBe(true);
	});
});

describe('a visit to another page', () => {
	beforeEach(() => keep('new'));

	it.each(['/', '/business', '/privacy'])(
		'waits for the network at %s, as the app’s page stands in only offline',
		async (path) => {
			const got = ask(path);
			await pass(LIMIT * 10);
			expect(got).toEqual({});
			answer();
			await pass(0);
			expect(got.text).toBe('from the network');
		}
	);

	it('gets the kept page when the network fails', async () => {
		const got = ask('/');
		network.reject(new TypeError('offline'));
		await pass(0);
		expect(got.text).toBe('new app');
	});
});

describe('with an older build’s cache still there', () => {
	beforeEach(() => {
		keep('old');
		keep('new');
	});

	it('answers the page from its own build', async () => {
		const got = ask('/app');
		await pass(LIMIT);
		expect(got.text).toBe('new app');
	});

	it('answers a file from its own build', async () => {
		const got = ask('/icon.svg', 'no-cors');
		await pass(0);
		expect(got.text).toBe('new icon');
	});
});

describe('what is kept for offline use', () => {
	it('holds the app’s files, and no picture of the site or the install dialog', async () => {
		let installed: Promise<unknown> | undefined;
		onInstall({
			waitUntil: (p) => {
				installed = p;
			}
		});
		await installed;
		expect(added).toContain('/app');
		expect(added).toContain('/icon.svg');
		expect(
			added.filter((path) => /^\/(hero|phone|chat|dsh)\//.test(path))
		).toEqual([]);
	});

	it.each([
		'/hero/grouped-light.webp',
		'/phone/table-light.webp',
		'/chat/orders-light.webp'
	])('leaves %s to the network', (path) => {
		expect(ask(path, 'no-cors')).toEqual({});
		// The file is one the build holds, so only its folder keeps the worker off it.
		expect(Object.keys(import.meta.glob('../../static/**'))).toContain(
			`../../static${path}`
		);
	});
});
