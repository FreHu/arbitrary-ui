// Checks on random columns that odd cells change nothing for the other rows, however many: a file with one typo, or
// with most of a column in another kind, reads as it did without them.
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

/** Works a formula out for the first `n` items: a value each, a percentage with its sign, or why it failed. */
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
	const failed = new Map(trial.failures.map((f) => [f.key, f.code]));
	return trial.values
		.slice(0, n)
		.map(
			({ key, value }) =>
				failed.get(key)
				?? (trial.unit === 'percent' && typeof value === 'number'
					? `${value}%`
					: value)
		);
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

/** Lists the kinds of text that can't tell by themselves what they are: the column's other cells are asked. */
const ASKS = new Set<Written>([
	...(['code', 'digits', 'price', 'grouped'] as const),
	...(['clock', 'version', 'address'] as const)
]);

describe('odd cells change no other row', () => {
	it.each(KINDS_WRITTEN)('in a column of kind %s', (a) => {
		const r = random(KINDS_WRITTEN.indexOf(a) + 7);
		for (const odd of KINDS_WRITTEN)
			for (const b of [a, pick(r, KINDS_WRITTEN)]) {
				const seed = whole(r, 1, 1e6);
				const { items, names } = table(seed, a, b);
				const [x, y] = names;
				const at = whole(r, 0, items.length);
				// One, half of the column, or most of it.
				// A bare number is a year where the others are dates.
				const count =
					ASKS.has(a) || ASKS.has(b) || (a === 'number' && odd === 'date')
						? 1
						: pick(r, [1, items.length, items.length * 4]);
				const odds = Array.from({ length: count }, () => ({
					[x]: WRITES[odd](r),
					[y]: pick(r, items)[y]
				}));
				const more = items.toSpliced(at, 0, ...odds);
				for (const op of ['+', '==', '<', '*']) {
					const formula = `${x} ${op} ${y}`;
					const without = results(items, formula, items.length);
					const withIt = results(more, formula, more.length).toSpliced(
						at,
						count
					);
					expect(
						withIt,
						`${formula}: ${a} ${op} ${b} with ${count} ${odd}, seed ${seed}`
					).toEqual(without);
				}
			}
	});
});
