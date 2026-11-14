import { describe, expect, it } from 'vitest';
import { imageField } from './shape';

const CDN = 'https://cdn.example.com/images/products/1406260';

describe('the image an object wraps', () => {
	it('is found in the shapes image APIs write', () => {
		// rohlik.cz
		expect(
			imageField({ path: `${CDN}/1406260-1.jpg`, backgroundColor: '#F6F6F6' })
		).toBe('path');
		// schema.org ImageObject
		expect(
			imageField({
				'@type': 'ImageObject',
				url: `${CDN}/front.png`,
				width: 512,
				height: 512
			})
		).toBe('url');
		// Shopify Storefront: an address with no extension, an image by the field holding it
		const shopify = {
			url: 'https://cdn.shopify.com/s/files/1/0001/products/kettle?v=1',
			altText: 'Kettle, front',
			width: 1200,
			height: 1200
		};
		expect(imageField(shopify, 'featuredImage')).toBe('url');
		expect(imageField(shopify, 'variant')).toBeUndefined();
		// Contentful
		expect(
			imageField({
				title: null,
				url: `${CDN}/hero.webp`,
				contentType: 'image/webp',
				width: 1600,
				height: 900
			})
		).toBe('url');
		// Strapi, flattened
		expect(
			imageField({
				id: 12,
				url: `${CDN}/kettle.jpg`,
				alternativeText: 'Kettle',
				mime: 'image/jpeg'
			})
		).toBe('url');
		// An image in the data itself
		expect(
			imageField({ src: 'data:image/png;base64,iVBORw0KGgo=', alt: 'dot' })
		).toBe('src');
	});

	it('is not a record that has a picture: that is named by its title', () => {
		expect(
			imageField({ name: 'Stillwater kettle', image: `${CDN}/front.jpg` })
		).toBeUndefined();
	});

	it('is none of several, as a set of sizes is', () => {
		expect(
			imageField({
				raw: `${CDN}/a.jpg`,
				small: `${CDN}/a-400.jpg`,
				thumb: `${CDN}/a-200.jpg`
			})
		).toBeUndefined();
	});

	it('is none where the other fields are more than plain values or too many', () => {
		expect(
			imageField({
				url: `${CDN}/a.jpg`,
				formats: { small: { url: `${CDN}/s.jpg` } }
			})
		).toBeUndefined();
		expect(
			imageField({
				url: `${CDN}/a.jpg`,
				a: 1,
				b: 2,
				c: 3,
				d: 4,
				e: 5,
				f: 6
			})
		).toBeUndefined();
		expect(
			imageField({ href: 'https://example.com/about', label: 'About' })
		).toBeUndefined();
	});
});
