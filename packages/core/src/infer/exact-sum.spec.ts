import { describe, expect, it } from 'vitest';
import { exactSum, placesOf, sumOfAmounts } from './exact-sum';
import { expectWithin } from '../timing-testing';

/** Adds `nums` exactly as decimals through BigInt, and returns the double nearest that total. */
function reference(nums: number[]): number {
	const p = Math.max(0, ...nums.map((n) => placesOf(n)));
	let t = 0n;
	for (const n of nums) {
		const [w, f = ''] = Math.abs(n).toFixed(p).split('.');
		const d = BigInt(w + f);
		t += n < 0 ? -d : d;
	}
	const neg = t < 0n;
	const s = (neg ? -t : t).toString().padStart(p + 1, '0');
	return Number(
		`${neg ? '-' : ''}${p ? `${s.slice(0, -p)}.${s.slice(-p)}` : s}`
	);
}

describe('exactSum', () => {
	it('adds decimals as written', () => {
		expect(exactSum([0.1, 0.2])).toBe(0.3);
		expect(exactSum([1.1, 2.2, 3.3])).toBe(6.6);
		expect(exactSum([1e-10, 2e-10, 3e-10])).toBe(6e-10);
		expect(exactSum([-0.1, 0.1])).toBe(0);
	});

	it('adds integers exactly, as a bigint past 2^53', () => {
		expect(exactSum([1, 2, 3])).toBe(6);
		expect(exactSum([Number.MAX_SAFE_INTEGER, 2])).toBe(9007199254740993n);
		expect(exactSum([12345678901234567890n, 10n])).toBe(12345678901234567900n);
		expect(exactSum([12345678901234567890n, -12345678901234567890n, 5])).toBe(
			5
		);
	});

	it('keeps amounts smaller than any rounding would', () => {
		expect(exactSum([1e-20, 2e-20])).toBeCloseTo(3e-20, 30);
	});

	it('gives the exact decimal total of numbers as files write them', () => {
		let seed = 7;
		const rnd = () =>
			(seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
		const misses: string[] = [];
		for (let trial = 0; trial < 200; trial++) {
			const mag = 10 ** Math.floor(rnd() * 10 - 4);
			const maxPlaces = Math.floor(rnd() * 8);
			const nums = Array.from({ length: 10 + Math.floor(rnd() * 3000) }, () =>
				Number(
					((rnd() * 2 - 0.6) * mag).toFixed(Math.floor(rnd() * (maxPlaces + 1)))
				)
			);
			const want = reference(nums);
			const got = exactSum(nums);
			const scaled =
				Math.abs(want) * 10 ** Math.max(...nums.map((n) => placesOf(n)));
			// Exact wherever the total, scaled to its places, fits a double's integers.
			if (scaled < Number.MAX_SAFE_INTEGER && got !== want)
				misses.push(`${got} for ${want}`);
		}
		expect(misses).toEqual([]);
	});

	it('takes about a plain sum’s time over a column', () => {
		const prices = Array.from({ length: 100_000 }, (_, i) =>
			Number(((i * 7919) % 100000) / 100)
		);
		const t0 = performance.now();
		expect(exactSum(prices)).toBe(49999500);
		// A plain sum takes under a millisecond; String() for each value's places took 4-7.
		expectWithin(performance.now() - t0, 50);
	});
});

describe('sumOfAmounts', () => {
	it('sums numbers and amounts written as text, an integer string past 2^53 exactly', () => {
		expect(sumOfAmounts([1.5, '2.25', null, 'n/a', ''])).toBe(3.75);
		expect(sumOfAmounts(['12345678901234567890', 10])).toBe(
			12345678901234567900n
		);
		expect(sumOfAmounts(['a', null])).toBeUndefined();
	});
});
