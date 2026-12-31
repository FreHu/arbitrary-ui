import { describe, expect, it } from 'vitest';
import { bytesToBase64 } from './base64';
import { pageEntries, type PageHead, type PageScript } from './page-data';

const URL = 'https://shop.test/mug';
const ld = (text: string): PageScript => ({
	attributes: { type: 'application/ld+json' },
	text
});

describe("a page's own metadata, the Page entry", () => {
	const head: PageHead = {
		lang: 'en',
		titles: ['Blue mug · Orbit Shop'],
		metas: [
			{ name: 'description', content: 'Stoneware mug, 350 ml.' },
			{ name: 'robots', content: 'noindex, follow' },
			{ property: 'og:title', content: 'Blue mug' },
			{ property: 'og:image', content: 'https://shop.test/a.jpg' },
			{ property: 'og:image', content: 'https://shop.test/b.jpg' },
			{ name: 'twitter:card', content: 'summary_large_image' },
			{ name: 'keywords', content: 'mug, blue ,stoneware' },
			{ name: 'author', content: 'Orbit' }
		],
		links: [
			{ rel: 'canonical', href: 'https://shop.test/mug' },
			{ rel: 'alternate', href: 'https://shop.test/cs/hrnek', hreflang: 'cs' },
			{ rel: 'alternate', href: 'https://shop.test/feed.xml' },
			{ rel: 'stylesheet', href: 'https://shop.test/a.css' }
		]
	};

	it('groups what search engines and shared links read, lengths stated', () => {
		const [page] = pageEntries(URL, [], head);
		expect(page.kind).toBe('page');
		expect(JSON.parse(page.text)).toEqual({
			title: 'Blue mug · Orbit Shop',
			titleLength: 21,
			description: 'Stoneware mug, 350 ml.',
			descriptionLength: 22,
			language: 'en',
			canonical: 'https://shop.test/mug',
			robots: 'noindex, follow',
			alternates: [{ hreflang: 'cs', href: 'https://shop.test/cs/hrnek' }],
			openGraph: {
				title: 'Blue mug',
				image: ['https://shop.test/a.jpg', 'https://shop.test/b.jpg']
			},
			twitter: { card: 'summary_large_image' },
			keywords: ['mug', 'blue', 'stoneware'],
			other: { author: 'Orbit' }
		});
		// The lengths' names explain on hover, loosely: no verdict in the data.
		expect(page.options?.titleLength?.description).toBeTruthy();
	});

	it('lists every title when the page writes two, and counts a person-read character as one', () => {
		const [page] = pageEntries(URL, [], {
			titles: ['Café 🍵', 'Other'],
			metas: [],
			links: []
		});
		expect(JSON.parse(page.text)).toEqual({
			title: ['Café 🍵', 'Other'],
			titleLength: 6
		});
		expect(page.notes).toEqual([
			{
				path: ['title'],
				text: 'The page writes 2 titles. Browsers show the first.'
			}
		]);
	});

	it('marks plain facts beside their fields: alternates without the page or a default', () => {
		const [page] = pageEntries(URL, [], head);
		expect(page.notes?.map((n) => n.path)).toEqual([
			['alternates'],
			['alternates']
		]);
	});

	it('marks a canonical link to another page, and finds the page among alternates by it', () => {
		const [page] = pageEntries(`${URL}/?utm_source=x`, [], {
			titles: ['Mug'],
			metas: [
				{ name: 'description', content: 'a' },
				{ name: 'description', content: 'b' }
			],
			links: [
				{ rel: 'canonical', href: '/mugs' },
				{ rel: 'alternate', href: '/mugs', hreflang: 'en' },
				{ rel: 'alternate', href: '/', hreflang: 'x-default' }
			]
		});
		expect(page.notes).toEqual([
			{
				path: ['description'],
				text: expect.stringContaining('2 descriptions')
			},
			{ path: ['canonical'], text: expect.stringContaining('another address') }
		]);
	});

	it('says nothing of a canonical link to the page itself, written another way', () => {
		const [page] = pageEntries(`${URL}?ref=1`, [], {
			titles: ['Mug'],
			metas: [],
			links: [
				{ rel: 'canonical', href: '/mug/' },
				{ rel: 'alternate', href: '/mug', hreflang: 'en' },
				{ rel: 'alternate', href: '/', hreflang: 'x-default' }
			]
		});
		expect(page.notes).toBeUndefined();
	});

	it('notes a page with no title on the entry itself, saying what shows instead', () => {
		const [page] = pageEntries(URL, [], {
			titles: ['  '],
			metas: [{ name: 'description', content: 'A mug.' }],
			links: []
		});
		expect(page.notes).toEqual([
			{ path: [], text: expect.stringContaining('show the address') }
		]);
	});

	it('makes no entry for a page whose head says nothing', () => {
		expect(pageEntries(URL, [], { titles: [], metas: [], links: [] })).toEqual(
			[]
		);
	});
});

describe("a page's JSON-LD", () => {
	it("lists a block that isn't strict JSON on its own, with why, beside the ones that read", () => {
		const entries = pageEntries(URL, [
			ld('{ "@type": "Product", "name": "Mug" }'),
			// A trailing comma: the app's own reader would forgive it, search engines don't.
			ld('{ "@type": "Organization", "name": "Orbit", }')
		]);
		expect(entries.map((e) => e.kind)).toEqual(['json-ld', 'broken-json-ld']);
		expect(JSON.parse(entries[0].text)).toMatchObject({ name: 'Mug' });
		expect(entries[1].text).toBe(
			'{ "@type": "Organization", "name": "Orbit", }'
		);
		expect(entries[1].error).toBeTruthy();
	});

	it('still lists a page whose only block is broken', () => {
		const entries = pageEntries(URL, [ld('{ "@type": "Product" ')]);
		expect(entries.map((e) => e.kind)).toEqual(['broken-json-ld']);
	});

	it('joins the blocks that read into one graph under their shared context', () => {
		const [entry] = pageEntries(URL, [
			ld('{ "@context": "https://schema.org", "@type": "WebSite" }'),
			ld('{ "@context": "https://schema.org", "@type": "Organization" }')
		]);
		expect(JSON.parse(entry.text)).toEqual({
			'@context': 'https://schema.org',
			'@graph': [{ '@type': 'WebSite' }, { '@type': 'Organization' }]
		});
	});
});

describe("a framework's page state", () => {
	const json = (id: string, text: string): PageScript => ({
		attributes: { type: 'application/json', id },
		text
	});
	const apolloCache = {
		ROOT_QUERY: { __typename: 'Query', theme: { __ref: 'Theme:1' } },
		'Theme:1': { __typename: 'Theme', name: 'Star Wars' }
	};

	it("lists Nuxt's state read back, and each useAsyncData result by its key", () => {
		const payload = JSON.stringify([
			['ShallowReactive', 1],
			{ data: 2, state: 5 },
			['ShallowReactive', 3],
			{ cart: 4, later: -1 },
			{ items: 6 },
			{},
			0
		]);
		const entries = pageEntries(URL, [json('__NUXT_DATA__', payload)]);
		expect(entries.map((e) => [e.method, e.label])).toEqual([
			['Nuxt', undefined],
			// A lazy result not fetched yet holds nothing: no entry.
			['Query', 'cart']
		]);
		expect(JSON.parse(entries[0].text)).toEqual({
			data: { cart: { items: 0 }, later: null },
			state: {}
		});
	});

	it('lists an Apollo cache in Next.js or Nuxt state on its own, named by where it is', () => {
		const next = pageEntries(URL, [
			json(
				'__NEXT_DATA__',
				JSON.stringify({
					props: { pageProps: { __APOLLO_STATE__: apolloCache } }
				})
			)
		]);
		expect(next.map((e) => [e.method, e.label])).toEqual([
			['Next.js', undefined],
			['Apollo', 'props.pageProps.__APOLLO_STATE__']
		]);
		expect(JSON.parse(next[1].text)).toEqual(apolloCache);
		const nuxt = pageEntries(URL, [
			json(
				'__NUXT_DATA__',
				JSON.stringify([{ state: 1 }, { apollo: 2 }, { ROOT_QUERY: 3 }, {}])
			)
		]);
		expect(nuxt.map((e) => [e.method, e.label])).toEqual([
			['Nuxt', undefined],
			['Apollo', 'state.apollo']
		]);
	});

	it("lists nothing for a Nuxt block that isn't a payload", () => {
		expect(pageEntries(URL, [json('__NUXT_DATA__', '{"a":1}')])).toEqual([]);
	});
});

describe('a number past what a double holds, in what a page carries', () => {
	const ID = '1234567890123456789';
	const script = (type: string, id: string, text: string): PageScript => ({
		attributes: { type, id },
		text
	});

	it('stays whole in every entry taken out of the Next.js state', () => {
		const state = `{ "props": { "pageProps": {
			"dehydratedState": { "queries": [
				{ "queryKey": ["order", ${ID}], "state": { "data": { "id": ${ID} } } }
			] },
			"__APOLLO_STATE__": { "ROOT_QUERY": { "id": ${ID} } }
		} } }`;
		const [, query, apollo] = pageEntries(URL, [
			script('application/json', '__NEXT_DATA__', state)
		]);
		expect(query.text).toBe(`{"id":${ID}}`);
		expect(query.label).toBe(`order ${ID}`);
		expect(apollo.text).toContain(ID);
	});

	it('stays whole where several JSON-LD blocks are joined, a long decimal too', () => {
		const price = '0.12345678901234567891';
		const [entry] = pageEntries(URL, [
			ld(
				`{ "@context": "https://schema.org", "sku": ${ID}, "price": ${price} }`
			),
			ld('{ "@type": "Organization" }')
		]);
		expect(entry.text).toContain(`"sku": ${ID}`);
		expect(entry.text).toContain(`"price": ${price}`);
	});

	it('leaves a block with a comment broken: search engines read plain JSON', () => {
		const [entry] = pageEntries(URL, [ld(`{ "sku": ${ID} /* the SKU */ }`)]);
		expect(entry.kind).toBe('broken-json-ld');
		expect(entry.error).toBeTruthy();
	});

	it("stays whole in Nuxt's state, a list of 64-bit integers too", () => {
		// The second is what devalue writes for `new BigInt64Array([1234567890123456789n])`.
		const bytes = new Uint8Array(new BigInt64Array([BigInt(ID)]).buffer);
		const payload = `[{ "data": 1 }, { "order": 2 }, { "id": 3, "ids": 4 }, ${ID},
			["BigInt64Array", 5], ["ArrayBuffer", "${bytesToBase64(bytes)}"]]`;
		const [, query] = pageEntries(URL, [
			script('application/json', '__NUXT_DATA__', payload)
		]);
		expect(query.text).toBe(`{"id":${ID},"ids":[${ID}]}`);
	});

	it("keeps an app's own bigint as text in Nuxt's state", () => {
		const payload = `[{ "data": 1 }, { "order": 2 }, ["BigInt", "${ID}"]]`;
		const [, query] = pageEntries(URL, [
			script('application/json', '__NUXT_DATA__', payload)
		]);
		expect(query.text).toBe(`"${ID}"`);
	});
});
