import { describe, expect, it } from 'vitest';
import { likelySeparator } from './list-separator';

describe('likelySeparator', () => {
	it('finds what most filled cells hold between short items, a semicolon before a comma', () => {
		expect(likelySeparator(['gift;priority', 'priority', 'a; b', null])).toBe(
			';'
		);
		expect(likelySeparator(['red, blue', 'red', 'green, red'])).toBe(',');
		expect(likelySeparator(['a|b', 'b|c'])).toBe('|');
		expect(likelySeparator(['a, b; c', 'd; e'])).toBe(';');
	});

	it('finds none in prose, in cells that seldom hold it, or in anything but text', () => {
		const prose =
			'The box arrived open and the lamp inside it was broken, so we sent another one, free of charge';
		expect(likelySeparator([prose, prose])).toBeUndefined();
		expect(likelySeparator(['a;b', 'c', 'd'])).toBeUndefined();
		expect(likelySeparator([12, '1;2'])).toBeUndefined();
		expect(likelySeparator([['a'], ['b']])).toBeUndefined();
		expect(likelySeparator([null, ''])).toBeUndefined();
	});
});
