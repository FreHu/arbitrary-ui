import { describe, expect, it } from 'vitest';
import {
	fetchSchema,
	publicAddress,
	SCHEMA_MAX_BYTES,
	type Allows
} from './fetch-schema';

const ORDERS = 'https://schemas.example.com/orders.json';
const anywhere: Allows = () => 'allowed';

/** Stands in for the web: answers each address from `site`, and notes what was asked. */
function web(site: Record<string, () => Response>) {
	const asked: { url: string; init: RequestInit }[] = [];
	const request = ((url: string, init: RequestInit) => {
		asked.push({ url, init });
		const answer = site[url];
		return answer
			? Promise.resolve(answer())
			: Promise.reject(new TypeError('fetch failed'));
	}) as typeof fetch;
	return { asked, request };
}

const redirect = (to: string) => () =>
	new Response(null, { status: 302, headers: { location: to } });

/** Says why ORDERS doesn't load from `site`. */
const failure = async (site: Record<string, () => Response>) => {
	const r = await fetchSchema(ORDERS, anywhere, { request: web(site).request });
	return 'failed' in r ? r.failed : r;
};

describe('publicAddress', () => {
	it.each([
		'https://json.schemastore.org/package.json',
		'https://schemas/orders.json',
		'https://8.8.8.8/s.json',
		'https://example.com:8443/s.json'
	])('takes %s', (url) => expect(publicAddress(url)).toBe(true));

	it.each([
		'http://example.com/s.json',
		'https://ann@example.com/s.json',
		'https://localhost/s.json',
		'https://localhost./s.json',
		'https://a.localhost/s.json',
		'https://printer.local/s.json',
		'https://metadata.internal/s.json',
		'https://127.0.0.1/s.json',
		'https://2130706433/s.json',
		'https://0x7f.1/s.json',
		'https://10.1.2.3/s.json',
		'https://172.31.0.1/s.json',
		'https://192.168.1.1/s.json',
		'https://169.254.169.254/latest',
		'https://[::1]/s.json',
		'https://[2001:db8::1]/s.json',
		'file:///etc/passwd',
		'nonsense'
	])('refuses %s', (url) => expect(publicAddress(url)).toBe(false));
});

describe('fetchSchema', () => {
	it('asks once, telling the site nothing more than the address', async () => {
		const { asked, request } = web({
			[ORDERS]: () => new Response('{"a":1}', { headers: { etag: '"1"' } })
		});
		expect(await fetchSchema(ORDERS, anywhere, { request })).toEqual({
			text: '{"a":1}',
			from: ORDERS,
			etag: '"1"'
		});
		expect(asked).toHaveLength(1);
		expect(asked[0].init).toMatchObject({
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			redirect: 'manual'
		});
		expect(Object.keys(asked[0].init.headers!)).toEqual(['accept']);
	});

	it.each<[string, Allows]>([
		['http://example.com/s.json', anywhere],
		['https://localhost/s.json', anywhere],
		[ORDERS, () => undefined],
		['https://ann:secret@example.com/s.json', () => 'trusted']
	])('asks nothing of %s, refused or not allowed', async (url, allows) => {
		const { asked, request } = web({});
		expect(await fetchSchema(url, allows, { request })).toEqual({
			failed: { reason: 'address' }
		});
		expect(asked).toEqual([]);
	});

	it('asks this machine where the editor itself does', async () => {
		const url = 'http://localhost:8123/s.json';
		const { request } = web({ [url]: () => new Response('{}') });
		expect(await fetchSchema(url, () => 'trusted', { request })).toHaveProperty(
			'text',
			'{}'
		);
	});

	it('follows redirects to allowed sites, relative ones too', async () => {
		const { request } = web({
			[ORDERS]: redirect('/v2/orders.json'),
			'https://schemas.example.com/v2/orders.json': redirect(
				'https://cdn.example.com/o.json'
			),
			'https://cdn.example.com/o.json': () => new Response('{}')
		});
		expect(await fetchSchema(ORDERS, anywhere, { request })).toMatchObject({
			from: 'https://cdn.example.com/o.json'
		});
	});

	it('stops at a redirect to a site not allowed, without asking it, though the first is trusted', async () => {
		const only: Allows = (url) =>
			new URL(url).hostname === 'schemas.example.com' ? 'trusted' : undefined;
		const to = 'https://other.example/s.json';
		const { asked, request } = web({ [ORDERS]: redirect(to) });
		expect(await fetchSchema(ORDERS, only, { request })).toEqual({
			failed: { reason: 'moved', to }
		});
		expect(asked).toHaveLength(1);
	});

	it.each(['https://192.168.0.1/s.json', 'http://example.com/', 'file:///x'])(
		'stops at a redirect to %s',
		async (to) =>
			expect(await failure({ [ORDERS]: redirect(to) })).toEqual({
				reason: 'address'
			})
	);

	it('gives up on redirects that go round', async () => {
		expect(await failure({ [ORDERS]: redirect(ORDERS) })).toEqual({
			reason: 'redirects'
		});
	});

	it('stops a body past the limit, though it states no length', async () => {
		let sent = 0;
		const endless = () =>
			new Response(
				new ReadableStream<Uint8Array>({
					pull(c) {
						sent += 65536;
						c.enqueue(new Uint8Array(65536));
					}
				})
			);
		expect(await failure({ [ORDERS]: endless })).toEqual({ reason: 'size' });
		expect(sent).toBeLessThan(SCHEMA_MAX_BYTES * 1.5);
	});

	it('says what else went wrong', async () => {
		expect(
			await failure({ [ORDERS]: () => new Response('', { status: 404 }) })
		).toEqual({ reason: 'status', status: 404 });
		expect(await failure({ [ORDERS]: () => new Response('<html>') })).toEqual({
			reason: 'json'
		});
		expect(await failure({})).toEqual({ reason: 'network' });
	});

	it('gives up on a site that doesn’t answer', async () => {
		const never = ((_: string, { signal }: RequestInit) =>
			new Promise((_resolve, reject) =>
				signal!.addEventListener('abort', () => reject(new Error('aborted')))
			)) as unknown as typeof fetch;
		expect(
			await fetchSchema(ORDERS, anywhere, { request: never, timeMs: 20 })
		).toEqual({ failed: { reason: 'time' } });
	});

	it('downloads nothing where the copy kept is current', async () => {
		const { asked, request } = web({
			[ORDERS]: () => new Response(null, { status: 304 })
		});
		expect(
			await fetchSchema(ORDERS, anywhere, { request, etag: '"1"' })
		).toEqual({ unchanged: true });
		expect(asked[0].init.headers).toHaveProperty('if-none-match', '"1"');
	});
});
