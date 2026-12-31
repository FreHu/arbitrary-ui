import { describe, expect, it } from 'vitest';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { pageReport } from './page-file';

/** Holds a saved product page: head metadata, two JSON-LD blocks (one with a trailing comma), and a drawing whose title isn't the page's. */
const PAGE = `<!doctype html>
<html lang="en">
<head>
	<title>Blue mug · Orbit Shop</title>
	<meta name="description" content="Stoneware mug, 350 ml.">
	<meta name="robots" content="index, follow">
	<meta property="og:title" content="Blue mug">
	<link rel="canonical" href="https://shop.test/mug">
	<link rel="alternate" hreflang="cs" href="https://shop.test/cs/hrnek">
	<script type="application/ld+json">{ "@context": "https://schema.org", "@type": "Product", "name": "Blue mug" }</script>
	<script type="application/ld+json">{ "@type": "Organization", "name": "Orbit", }</script>
	<script>window.analytics = {};</script>
</head>
<body>
	<svg><title>Mug icon</title></svg>
	<h1>Blue mug</h1>
</body>
</html>`;

describe('a saved web page, read as the side panel reads a live one', () => {
	const report = pageReport(PAGE, 'https://shop.test/mug');

	it("gives its metadata as the Page entry does, the drawing's title left out", () => {
		expect(report.page).toEqual({
			title: 'Blue mug · Orbit Shop',
			titleLength: 21,
			description: 'Stoneware mug, 350 ml.',
			descriptionLength: 22,
			language: 'en',
			canonical: 'https://shop.test/mug',
			robots: 'index, follow',
			alternates: [{ hreflang: 'cs', href: 'https://shop.test/cs/hrnek' }],
			openGraph: { title: 'Blue mug' }
		});
	});

	it('names the fields the side panel marks, with what it says', () => {
		expect(report.pageNotes).toEqual([
			{ field: 'alternates', note: expect.stringContaining('x-default') },
			{ field: 'alternates', note: expect.stringContaining('this page') }
		]);
	});

	it("gives its JSON-LD, and a block that isn't valid JSON apart with why", () => {
		expect(report.jsonLd).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: 'Blue mug'
		});
		const invalid = report.invalidJsonLd as { error: string; text: string }[];
		expect(invalid).toHaveLength(1);
		expect(invalid[0].text).toContain('"Orbit", }');
		expect(invalid[0].error).toBeTruthy();
	});

	it("leaves out what the page doesn't have, and ignores scripts that are code", () => {
		expect(Object.keys(report)).toEqual([
			'page',
			'pageNotes',
			'jsonLd',
			'invalidJsonLd'
		]);
	});

	it('reads Next.js state and its queries from a server-rendered page', () => {
		const next = pageReport(
			`<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
				{
					props: {
						pageProps: {
							dehydratedState: {
								queries: [
									{ queryKey: ['orders'], state: { data: [{ id: 1 }] } }
								]
							}
						}
					}
				}
			)}</script></body></html>`,
			'https://shop.test/'
		);
		expect(next.queries).toEqual([{ key: 'orders', data: [{ id: 1 }] }]);
		expect(next.nextData).toBeTruthy();
	});

	it("reads Nuxt's state, its results and an Apollo cache in it", () => {
		const payload = [
			{ data: 1, state: 3 },
			{ orders: 2 },
			[],
			{ apollo: 4 },
			{ ROOT_QUERY: 5 },
			{}
		];
		const nuxt = pageReport(
			`<html><body><script id="__NUXT_DATA__" type="application/json" data-ssr="true">${JSON.stringify(payload)}</script></body></html>`,
			'https://shop.test/'
		);
		expect(Object.keys(nuxt)).toEqual(['nuxtData', 'queries', 'apollo']);
		expect(nuxt.queries).toEqual([{ key: 'orders', data: [] }]);
		expect(nuxt.apollo).toEqual([
			{ at: 'state.apollo', cache: { ROOT_QUERY: {} } }
		]);
	});
});

describe('a number past 2^53 in a saved page', () => {
	it('is printed whole', () => {
		const ID = '1234567890123456789';
		const report = pageReport(
			`<html><body><script type="application/ld+json">{ "sku": ${ID} }</script>
			<script id="__NEXT_DATA__" type="application/json">{ "id": ${ID} }</script></body></html>`,
			'https://shop.test/'
		);
		expect(stringify(report)).toBe(
			`{"jsonLd":{"sku":${ID}},"nextData":{"id":${ID}}}`
		);
	});
});
