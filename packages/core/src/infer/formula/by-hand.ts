// Tells what the numbers written along a product do to an amount's scale: `total_cents / 100` makes it whole by hand,
// `price * 100` counts it in cents, `amount * 21 / 100` takes a share of it. One rule: a scale divided by the factors
// written so far is the scale the numbers are in now. It counts once it comes to whole amounts, or to the scale of what
// they meet; until then the factors only multiply the amount.
import { minorDigits } from '../values/money';
import { writtenNumber } from './paths';
import type { Node } from './syntax';

/** Says how much one written number stands for: 0.01 for cents; `minor` for the smallest unit of each row's currency, as yen have no cents. */
export type Scale = number | 'minor';

/** Gives a scale as a number, for an amount in `currency`. */
export const scaleAt = (scale: Scale, currency: string | undefined): number =>
	scale === 'minor' ? 10 ** -minorDigits(currency) : scale;

/** Gives the scale people write by hand: two decimal places, whichever currency. */
const written = (scale: Scale) => (scale === 'minor' ? HUNDREDTH : scale);
const HUNDREDTH = 0.01;

/** Holds the factors written since the scale was last known: powers of ten, which scale, apart from the others. */
export interface Factors {
	tens: number;
	/** Holds what else it is multiplied by, and what else it is divided by. */
	over: number;
	rest: number;
}
const ONE: Factors = { tens: 1, rest: 1, over: 1 };
const total = (f: Factors) => Math.abs((f.tens * f.rest) / f.over);

/** Counts a percentage's hundredths: 20 for `20%`, which a `/ 100` further along takes back. */
export const HUNDREDTHS: Factors = { ...ONE, tens: 100 };

/** Says what is known of a number's scale and of the factors written on it. */
export interface Scaled {
	scale: Scale;
	/** Says an option or a written factor states the scale; else the name does, or nothing. */
	stated?: true;
	by?: Factors;
	/** Holds the scale it had before it was made whole by hand. */
	made?: Scale;
	/** Says it may be a share or a whole amount, as `* 1.21 / 100` is: a number of no currency. */
	unsure?: true;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-9;

/** Gives the factors written as `node`, each number of `3 * 100` apart; undefined where it isn't written numbers alone, or is 0. */
export function factorsOf(node: Node): Factors | undefined {
	const n = writtenNumber(node);
	if (!n) return undefined;
	if (node.type === 'binary' && (node.op === '*' || node.op === '/')) {
		const [a, b] = [factorsOf(node.left), factorsOf(node.right)];
		return a && b && product(a, node.op === '/' ? inverse(b) : b);
	}
	const power = 10 ** Math.round(Math.log10(Math.abs(n)));
	return near(Math.abs(n), power)
		? { ...ONE, tens: power }
		: { ...ONE, rest: n };
}
const product = (a: Factors, b: Factors): Factors => ({
	tens: a.tens * b.tens,
	rest: a.rest * b.rest,
	over: a.over * b.over
});
export const inverse = ({ tens, rest, over }: Factors): Factors => ({
	tens: 1 / tens,
	rest: over,
	over: rest
});

/** Gives a number of a known scale, no factor pending. */
function settled<T extends Scaled>(m: T): T {
	const out = { ...m };
	delete out.by;
	delete out.made;
	return out;
}

/** Multiplies a number by factors, and says what its scale is then. */
export function times<T extends Scaled>(m: T, f: Factors | undefined): T {
	if (!f) return m;
	const by = product(m.by ?? ONE, f);
	const from = written(m.made ?? m.scale);
	const { made } = m;
	const as = (more: Partial<Scaled>): T => ({ ...settled(m), ...more });
	const all = total(by);
	// Whole by hand, and multiplied back: a percentage took the hundred, or `/ 100 * 100`.
	if (made !== undefined && near(all * from, 1)) return as({ scale: made });
	if (near(all, 1)) return as(made === undefined ? {} : { made });
	const further = as({ by, ...(made !== undefined && { made }) });
	if (from === 1 || made !== undefined) return further;
	const whole = as({ scale: 1, made: m.scale, stated: true });
	if (near(all, from)) return whole;
	if (!near(by.tens, from)) return further;
	// The step to whole amounts, with another number beside it. Only a hundred may belong to that one: 21 / 100.
	if (from !== HUNDREDTH || by.rest === 1) return whole;
	return Number.isInteger(by.rest / by.over)
		? as({})
		: as({ scale: 1, stated: true, unsure: true });
}

/** Gives the scale a number is in by the factors written on it, where it is that of one of `others`. */
export function meeting<T extends Scaled>(m: T, others: readonly Scale[]): T {
	if (!m.by) return m;
	const from = written(m.scale);
	const { by } = m;
	const found = others
		.map(written)
		.find((s) => near(from / by.tens, s) || near(from / total(by), s));
	if (found === undefined || near(found, from)) return m;
	return { ...settled(m), scale: found, stated: true };
}
