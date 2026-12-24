import type { Fetched } from '@arbitrary-ui/node/fetch-schema';
import { KeptSchemas, type KeptSchema } from '@arbitrary-ui/node/kept-schemas';
import { describe, expect, it, vi } from 'vitest';
import { WebSchemas, type SchemaRules } from './web-schemas';

const ORDERS = 'https://schemas.example.com/orders.json';
const DAY = 24 * 60 * 60 * 1000;

/** Keeps copies in memory alone. */
function copies(...kept: KeptSchema[]) {
	const held = new Map(kept.map((k) => [k.url, k]));
	const c = new KeptSchemas('unused');
	c.read = (url) => Promise.resolve(held.get(url));
	c.write = (k) => Promise.resolve(void held.set(k.url, k));
	return c;
}

/** Builds the schemas of a file, from a web that answers as `site` says. */
function schemas(
	site: Record<string, Fetched>,
	{
		sites = [],
		blocked,
		kept = copies()
	}: {
		sites?: string[];
		blocked?: SchemaRules['blocked'];
		kept?: KeptSchemas;
	} = {}
) {
	const asked: string[] = [];
	const changed = vi.fn();
	const rules: { now: SchemaRules } = {
		now: {
			blocked,
			allows: (url) =>
				sites.includes(new URL(url).host) ? 'allowed' : undefined
		}
	};
	const s = new WebSchemas(
		() => rules.now,
		kept,
		changed,
		(url) => {
			asked.push(url);
			return Promise.resolve(
				site[url] ?? { failed: { reason: 'network' as const } }
			);
		}
	);
	/** Reads as the preview does, again once what was asked for came. */
	const read = async (url = ORDERS) => {
		s.start();
		const before = changed.mock.calls.length;
		const first = await s.read(url);
		if (s.loads[url]?.why !== 'loading') return first;
		await expect.poll(() => changed.mock.calls.length).toBeGreaterThan(before);
		s.start();
		return s.read(url);
	};
	return { s, asked, changed, read, rules };
}

const text = '{"title":"Orders"}';
const came = { [ORDERS]: { text, from: ORDERS } };
const yes = () => Promise.resolve(true);
const sites = ['schemas.example.com'];

describe('a schema on the web', () => {
	it('downloads from an allowed site, once', async () => {
		const { read, asked, s } = schemas(came, { sites });
		expect(await read()).toBe(text);
		expect(await read()).toBe(text);
		expect(asked).toEqual([ORDERS]);
		expect(s.loads).toEqual({});
	});

	it('waits for the reader anywhere else, and asks nothing before', async () => {
		const { read, asked, s, changed } = schemas(came);
		expect(await read()).toBeUndefined();
		expect(s.loads).toEqual({ [ORDERS]: { why: 'ask' } });

		await s.load(ORDERS, () => Promise.resolve(false));
		expect(await read()).toBeUndefined();
		expect(asked).toEqual([]);
		expect(changed).not.toHaveBeenCalled();

		await s.load(ORDERS, yes);
		expect(await read()).toBe(text);
	});

	it('is forgotten as allowed once another file shows', async () => {
		const { read, s } = schemas(came);
		await read();
		await s.load(ORDERS, yes);
		await read();
		s.reset();
		expect(await read()).toBeUndefined();
		expect(s.loads[ORDERS]).toEqual({ why: 'ask' });
	});

	it.each(['off', 'untrusted'] as const)(
		'loads nothing while downloads are %s, a kept copy and a click included',
		async (blocked) => {
			const kept = copies({
				url: ORDERS,
				from: ORDERS,
				text,
				checked: Date.now()
			});
			const { read, s, asked } = schemas(came, { sites, blocked, kept });
			const ask = vi.fn(yes);
			expect(await read()).toBeUndefined();
			expect(s.loads[ORDERS]).toEqual({ why: blocked });
			await s.load(ORDERS, ask);
			expect(ask).not.toHaveBeenCalled();
			expect(asked).toEqual([]);
		}
	);

	it('never asks about an address schemas don’t load from', async () => {
		const { read, s } = schemas({});
		const ask = vi.fn(yes);
		for (const url of [
			'http://example.com/s.json',
			'https://10.0.0.1/s.json'
		]) {
			await read(url);
			expect(s.loads[url]).toMatchObject({ failure: { reason: 'address' } });
			await s.load(url, ask);
		}
		expect(ask).not.toHaveBeenCalled();
	});

	it('that failed isn’t asked for again until the reader says so', async () => {
		const site: Record<string, Fetched> = {};
		const { read, s, asked } = schemas(site, { sites });
		await read();
		await read();
		expect(asked).toHaveLength(1);
		expect(s.loads[ORDERS]).toEqual({
			why: 'failed',
			failure: { reason: 'network' }
		});
		site[ORDERS] = { text, from: ORDERS };
		await s.load(ORDERS, yes);
		expect(await read()).toBe(text);
	});

	it('that moved to another site asks about that one', async () => {
		const to = 'https://other.example/orders.json';
		const { read, s } = schemas(
			{ [ORDERS]: { failed: { reason: 'moved', to } } },
			{ sites }
		);
		await read();
		const ask = vi.fn(yes);
		await s.load(ORDERS, ask);
		expect(ask).toHaveBeenCalledWith(to);
	});

	it('kept over two days is asked for again, and applies meanwhile', async () => {
		const checked = Date.now() - 3 * DAY;
		const old = { url: ORDERS, from: ORDERS, text: '{}', etag: '1', checked };
		const { read, s, asked, changed } = schemas(came, {
			sites,
			kept: copies(old)
		});
		expect(await read()).toBe('{}');
		await expect.poll(() => changed.mock.calls.length).toBe(1);
		expect(await read()).toBe(text);
		expect(asked).toHaveLength(1);
		expect(s.loads).toEqual({});
	});

	it('kept over two days still applies without a connection, and says its age', async () => {
		const checked = Date.now() - 3 * DAY;
		const kept = copies({ url: ORDERS, from: ORDERS, text, checked });
		const { read, s, changed } = schemas({}, { sites, kept });
		await read();
		await expect.poll(() => changed.mock.calls.length).toBe(1);
		expect(await read()).toBe(text);
		expect(s.loads[ORDERS]).toEqual({
			why: 'old',
			since: checked,
			failure: { reason: 'network' }
		});
	});

	it('unchanged on its site counts as current again', async () => {
		const checked = Date.now() - 3 * DAY;
		const kept = copies({
			url: ORDERS,
			from: ORDERS,
			text,
			etag: '1',
			checked
		});
		const { read, asked, changed } = schemas(
			{ [ORDERS]: { unchanged: true } },
			{ sites, kept }
		);
		await read();
		await expect.poll(() => changed.mock.calls.length).toBe(1);
		expect(await read()).toBe(text);
		expect(asked).toHaveLength(1);
	});

	it('kept from a site no longer allowed doesn’t apply', async () => {
		const from = 'https://other.example/orders.json';
		const kept = copies({ url: ORDERS, from, text, checked: Date.now() });
		const { read, s } = schemas(
			{ [ORDERS]: { failed: { reason: 'moved', to: from } } },
			{ sites, kept }
		);
		expect(await read()).toBeUndefined();
		expect(s.loads[ORDERS]).toMatchObject({ failure: { reason: 'moved' } });
	});

	it('stops where the files together are too large', async () => {
		const big = '{}'.padStart(2 * 1024 * 1024);
		const urls = [1, 2, 3, 4, 5].map((n) => `${ORDERS}?${n}`);
		const kept = copies(
			...urls.map((url) => ({
				url,
				from: url,
				text: big,
				checked: Date.now()
			}))
		);
		const { s } = schemas({}, { sites, kept });
		const read = [];
		for (const url of urls) read.push((await s.read(url)) !== undefined);
		expect(read).toEqual([true, true, true, true, false]);
		expect(s.loads[urls[4]]).toMatchObject({ failure: { reason: 'total' } });
	});
});
