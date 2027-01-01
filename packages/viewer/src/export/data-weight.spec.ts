import { stringify } from '@arbitrary-ui/core/infer/json';
import { describe, expect, it } from 'vitest';
import { dataWeight } from './data-weight';
import { documentScript } from './page';

let seed = 7;
/** Gives the next of a row of random numbers under `n`, the same each run (mulberry32). */
function random(n: number): number {
	seed = (seed + 0x6d2b79f5) | 0;
	let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
	return ((x ^ (x >>> 14)) >>> 0) % n;
}
const ROWS = Array.from({ length: 30_000 }, (_, i) => ({
	id: i,
	name: `customer ${random(1e9).toString(36)}`,
	amount: random(1e6) / 100,
	state: ['open', 'paid', 'late'][random(3)]
}));

describe('what a value weighs in a page', () => {
	it.each([
		['a large table', ROWS],
		['one under a wrapper', { data: { rows: ROWS }, total: 30_000 }],
		['a small one', ROWS.slice(0, 50)]
	])('%s is reckoned within a tenth', async (_, value) => {
		const real = (await documentScript(stringify(value))).length;
		const said = await dataWeight(value);
		expect(Math.abs(said / real - 1)).toBeLessThan(0.1);
	});
});
