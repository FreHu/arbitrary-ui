import { describe, expect, it } from 'vitest';
import { compareSuggestions, roundUp, rulesIn } from './compare-suggest';

describe('compareSuggestions', () => {
	it('offers letter case for texts that differ in case, with how many it lets pass', () => {
		expect(
			compareSuggestions([
				['Shipped', 'SHIPPED'],
				['Paid', 'Refunded']
			])
		).toEqual([
			{ rule: { ignoreCase: true }, passes: 1 },
			{ rule: false, passes: 2 }
		]);
	});

	it('offers nothing a rule in force already does, and no rule that lets nothing pass', () => {
		expect(
			compareSuggestions([[' Shipped', 'shipped']], { ignoreCase: true })
		).toEqual([
			{ rule: { trim: true }, passes: 1 },
			{ rule: false, passes: 1 }
		]);
	});

	it('sizes a tolerance to the pair pointed at, as a round step and as a share', () => {
		expect(compareSuggestions([[10, 10.004]], {}, [10, 10.004])).toEqual([
			{ rule: { tolerance: 0.005 }, passes: 1 },
			{ rule: { tolerance: '0.05%' }, passes: 1 },
			{ rule: false, passes: 1 }
		]);
	});

	it('sizes it to the middle difference of a column, so one outlier stays a difference', () => {
		const pairs = [
			[100, 101],
			[200, 201],
			[300, 900]
		] as const;
		expect(compareSuggestions(pairs)[0]).toEqual({
			rule: { tolerance: 1 },
			passes: 2
		});
	});

	it('offers the order for lists that hold the same items', () => {
		expect(
			compareSuggestions([
				[
					['a', 'b'],
					['b', 'a']
				]
			])[0]
		).toEqual({
			rule: { unordered: true },
			passes: 1
		});
	});
});

describe('roundUp', () => {
	it('rounds up to 1, 2 or 5 times a power of ten', () => {
		expect([0.004, 0.005, 0.03, 0.11, 7, 10].map(roundUp)).toEqual([
			0.005, 0.005, 0.05, 0.2, 10, 10
		]);
	});
});

describe('rulesIn', () => {
	it('lists each rule of a compare option as its own choice', () => {
		expect(rulesIn({ ignoreCase: true, tolerance: '1%' })).toEqual([
			{ ignoreCase: true },
			{ tolerance: '1%' }
		]);
		expect(rulesIn(false)).toEqual([false]);
		expect(rulesIn(undefined)).toEqual([]);
	});
});
