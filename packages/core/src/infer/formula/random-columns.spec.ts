// Checks on random columns that one odd cell changes nothing for the other rows: a file with one typo reads as it
// did without it.
import { describe, expect, it } from 'vitest';
import {
	KINDS_WRITTEN,
	NAMES,
	pick,
	random,
	whole,
	WRITES,
	type Written
} from '../columns-testing';
import { rowsOf } from '../infer-testing';
import { tryFormula } from './table';

type Item = Record<string, unknown>;

/** Works a formula out for the first `n` items: a value each, or why it failed. */
function results(items: Item[], formula: string, n: number) {
	const trial = tryFormula(
		rowsOf(items),
		Object.keys(items[0]),
		formula,
		() => undefined,
		{
			first: items.length,
			every: true
		}
	);
	const failed = new Map(
		trial.failures.map((f) => [f.key, `${f.code} ${JSON.stringify(f.detail)}`])
	);
	return trial.values
		.slice(0, n)
		.map(({ key, value }) => failed.get(key) ?? value);
}

/** Makes the items of two columns, each of one kind. */
function table(
	seed: number,
	a: Written,
	b: Written
): { items: Item[]; names: [string, string] } {
	const r = random(seed);
	const x = pick(r, NAMES);
	const y = pick(
		r,
		NAMES.filter((n) => n !== x)
	);
	const items = Array.from({ length: whole(r, 20, 40) }, () => ({
		[x]: WRITES[a](r),
		[y]: WRITES[b](r)
	}));
	return { items, names: [x, y] };
}

describe('one odd cell changes no other row', () => {
	it.each(KINDS_WRITTEN)('in a column of kind %s', (a) => {
		const r = random(KINDS_WRITTEN.indexOf(a) + 7);
		for (const odd of KINDS_WRITTEN)
			for (const b of [a, pick(r, KINDS_WRITTEN)]) {
				const seed = whole(r, 1, 1e6);
				const { items, names } = table(seed, a, b);
				const [x, y] = names;
				const at = whole(r, 0, items.length);
				const more = items.toSpliced(at, 0, {
					[x]: WRITES[odd](r),
					[y]: WRITES[b](r)
				});
				for (const op of ['+', '==', '<', '*']) {
					const formula = `${x} ${op} ${y}`;
					const without = results(items, formula, items.length);
					const withIt = results(more, formula, more.length).toSpliced(at, 1);
					expect(
						withIt,
						`${a} ${op} ${b} with one ${odd}, seed ${seed}`
					).toEqual(without);
				}
			}
	});
});
