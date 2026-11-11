import { describe, expect, it } from 'vitest';
import { PRODUCT_BRAND, shownBrand } from './brand';

describe('the brand line', () => {
	it("is the product's name and address when the host sets none", () => {
		expect(shownBrand(undefined)).toEqual({
			text: PRODUCT_BRAND.text,
			href: PRODUCT_BRAND.link
		});
	});

	it("is the host's own, or none", () => {
		expect(
			shownBrand({ text: 'Acme Inspector', link: 'https://acme.example/' })
		).toEqual({ text: 'Acme Inspector', href: 'https://acme.example/' });
		expect(shownBrand({ text: 'Acme' })).toEqual({ text: 'Acme' });
		expect(shownBrand(false)).toBeUndefined();
		expect(shownBrand({ text: '  ' })).toBeUndefined();
	});

	it('links only to web addresses', () => {
		expect(shownBrand({ text: 'x', link: 'javascript:alert(1)' })).toEqual({
			text: 'x'
		});
		expect(shownBrand({ text: 'x', link: 'not a url' })).toEqual({ text: 'x' });
	});
});
