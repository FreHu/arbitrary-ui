import { describe, expect, it } from 'vitest';
import { size, urlParts } from './capture';

describe('urlParts', () => {
	it('splits the last path segment, which tells requests apart, from the rest', () => {
		expect(
			urlParts(
				'https://api.example.com/v1/orders?page=2',
				'https://shop.example.com/'
			)
		).toEqual({
			lead: 'api.example.com/v1/',
			name: 'orders',
			query: '?page=2'
		});
	});

	it("drops the host of the page's own site", () => {
		expect(
			urlParts(
				'https://shop.example.com/assets/sparkles_dark_v4.json',
				'https://shop.example.com/cart'
			)
		).toEqual({ lead: '/assets/', name: 'sparkles_dark_v4.json', query: '' });
	});

	it('keeps the host when no page is given', () => {
		expect(urlParts('https://example.com/a/b').lead).toBe('example.com/a/');
	});

	it('names a path ending in a slash by its last segment', () => {
		expect(urlParts('https://example.com/api/users/')).toMatchObject({
			lead: 'example.com/api/',
			name: 'users'
		});
	});

	it('keeps a port with the host', () => {
		expect(urlParts('http://localhost:8080/data.json').lead).toBe(
			'localhost:8080/'
		);
	});

	it('gives text that is no URL as the name, whole', () => {
		expect(urlParts('not a url')).toEqual({
			lead: '',
			name: 'not a url',
			query: ''
		});
	});
});

describe('size', () => {
	it('writes the size as cells write sizes', () => {
		expect(size('x'.repeat(12_345))).toMatch(/^12(\.\d)? KB$/);
		expect(size('')).toMatch(/^0\s?B$/);
	});
});
