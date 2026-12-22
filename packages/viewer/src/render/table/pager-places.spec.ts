import { describe, expect, it } from 'vitest';
import { pagerPlaces, type PagerContext } from './pager-places';

const at = (o: Partial<PagerContext> = {}) =>
	pagerPlaces({
		option: undefined,
		pick: undefined,
		unpaged: false,
		toolbar: true,
		searchOpen: false,
		pageCount: 5,
		...o
	});

describe('pagerPlaces', () => {
	it('puts the controls below by default', () => {
		expect(at()).toEqual({ above: false, below: true });
	});

	it('follows the reader’s pick', () => {
		expect(at({ pick: 'bottom' })).toEqual({ above: false, below: true });
		expect(at({ pick: 'top' })).toEqual({ above: true, below: false });
	});

	it('follows the table’s pager option over the reader’s pick', () => {
		expect(at({ option: 'bottom', pick: 'top' })).toEqual({
			above: false,
			below: true
		});
	});

	it('shows none in an unpaged table', () => {
		expect(at({ option: 'none', unpaged: true })).toEqual({
			above: false,
			below: false
		});
	});

	it('puts them below in cards, which page though the pick is no pages', () => {
		expect(at({ pick: 'none' })).toEqual({ above: false, below: true });
	});

	it('below, shows them on one page only where they are below alone', () => {
		expect(at({ pick: 'both', pageCount: 1 })).toEqual({
			above: true,
			below: false
		});
		expect(at({ pick: 'bottom', pageCount: 1 })).toEqual({
			above: false,
			below: true
		});
	});

	it('moves them below while the search covers the toolbar, or with no toolbar', () => {
		expect(at({ pick: 'top', searchOpen: true })).toEqual({
			above: false,
			below: true
		});
		expect(at({ pick: 'top', toolbar: false }).below).toBe(true);
	});

	it('without a toolbar, keeps a one-page table’s below hidden', () => {
		expect(at({ pick: 'bottom', toolbar: false, pageCount: 1 }).below).toBe(
			false
		);
	});
});
