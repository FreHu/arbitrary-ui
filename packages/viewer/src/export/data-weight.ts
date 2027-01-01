// Reckons how much a value weighs in an exported page, before it is made.
import { stringify } from '@arbitrary-ui/core/infer/json';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { documentScript } from './page';

/** Weighs a list of up to this many items whole; of a longer one, as many of its items. */
const WEIGHED = 6000;
/** Takes those items in this many runs, spread over the list: rows in a row pack as the page packs them. */
const RUNS = 3;

/** Looks this far into objects for long lists: a table under its wrapper. */
const DEEP = 3;

const weigh = async (value: unknown) =>
	(await documentScript(stringify(value) ?? '')).length;

/**
 * Gives about how many characters `value` takes in a page: packed as the page packs it, a long list by a part of it,
 * as packing all of a million rows would hold the page up.
 */
export async function dataWeight(value: unknown): Promise<number> {
	const long: unknown[][] = [];
	const rest = await weigh(withoutLong(value, long, 0));
	const weights = await Promise.all(
		long.map(async (items) => {
			const run = WEIGHED / RUNS;
			const step = (items.length - run) / (RUNS - 1);
			const some = Array.from({ length: RUNS }, (_, i) => {
				const from = Math.round(i * step);
				return items.slice(from, from + run);
			}).flat();
			return ((await weigh(some)) * items.length) / some.length;
		})
	);
	return weights.reduce((a, b) => a + b, rest);
}

/** Gives `value` with each long list in it empty, and adds those to `long`. */
function withoutLong(
	value: unknown,
	long: unknown[][],
	depth: number
): unknown {
	if (Array.isArray(value)) {
		if (value.length <= WEIGHED) return value;
		long.push(value);
		return [];
	}
	if (value instanceof MarkdownDoc)
		return {
			...value,
			blocks: value.blocks.map((b) =>
				b.kind === 'data' ? { ...b, value: withoutLong(b.value, long, 0) } : b
			)
		};
	if (depth >= DEEP || !isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).map(([k, v]) => [k, withoutLong(v, long, depth + 1)])
	);
}
