import { describe, expect, it } from 'vitest';
import type { Capture } from './capture';
import { filterCaptures } from './capture-filter';

const capture = (id: number, method: string, url: string, tooltip?: string) =>
	({
		id,
		method,
		url,
		tooltip,
		status: 200,
		text: '{}',
		at: 0,
		count: 1
	}) as Capture;

const captures = [
	capture(1, 'GET', 'https://shop.test/api/orders'),
	capture(2, 'POST', 'https://api.other.test/me/účty'),
	capture(3, 'GET', 'https://shop.test/page', 'query ProductList')
];
const ids = (list: Capture[]) => list.map((c) => c.id);

describe('which captures a query leaves in the list', () => {
	it('lists every capture, newest first, for a query without words', () => {
		expect(ids(filterCaptures(captures, '  '))).toEqual([3, 2, 1]);
	});

	it('keeps those holding every word, in any order, of the method and URL', () => {
		expect(ids(filterCaptures(captures, 'orders get'))).toEqual([1]);
		expect(ids(filterCaptures(captures, 'post other'))).toEqual([2]);
	});

	it('ignores case and accents', () => {
		expect(ids(filterCaptures(captures, 'UCTY'))).toEqual([2]);
	});

	it('reads the tooltip a query carries in place of its URL', () => {
		expect(ids(filterCaptures(captures, 'productlist'))).toEqual([3]);
	});

	it('lists nothing when no capture holds every word', () => {
		expect(filterCaptures(captures, 'orders post')).toEqual([]);
	});
});
