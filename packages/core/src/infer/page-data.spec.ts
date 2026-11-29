import { describe, expect, it } from 'vitest';
import { pageEntries, type PageScript } from './page-data';

const URL = 'https://shop.test/mug';
const ld = (text: string): PageScript => ({
	attributes: { type: 'application/ld+json' },
	text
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
