import { describe, expect, it } from 'vitest';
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
