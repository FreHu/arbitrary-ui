// Tells what the numbers written along a product do to an amount's scale, in one rule. Factors that come to exactly the
// scale make it whole (`total_cents / 100`). A share keeps the scale: a percentage takes the hundred (`* 21 / 100`), or
// nothing is divided by a written ten, hundred or thousand (`* 1.2`). Any other amount divided by one may be whole or
// not (`/ impressions * 1000 / 100`): it is the number the arithmetic gives, with no currency and no scale.
import { minorPerWhole, type MinorUnit } from '../values/money';

/** Says how much one written number stands for: 0.01 for cents; a MinorUnit for the smallest unit of each row's currency, as yen have no cents. */
export type Scale = number | MinorUnit;

/** Gives a scale as a number, for an amount in `currency`. */
export const scaleAt = (scale: Scale, currency: string | undefined): number =>
	typeof scale === 'number' ? scale : 1 / minorPerWhole(currency, scale);

/** Gives the scale people write by hand: two decimal places, whichever currency. */
const written = (scale: Scale) =>
	typeof scale === 'number' ? scale : HUNDREDTH;
const HUNDREDTH = 0.01;

/** Holds what an amount was multiplied and divided by since its scale was last known. */
export interface Factors {
	/** Multiplies up every written number, a divisor as its inverse. */
	all: number;
	/** Multiplies up the written divisors that may scale: 100, and the hundred in 1200. */
	tens: number;
	/** Multiplies up the powers of ten it was multiplied by: `price * 100` counts in cents. */
	up: number;
	/** Counts the hundredths a `/ 100` would take: 21 in `* 21 / 100`. NaN once anything but a power of ten divides. */
	percent: number;
}
const NONE: Factors = { all: 1, tens: 1, up: 1, percent: 1 };

/** Counts a percentage's hundredths: 20 for `20%`, which a `/ 100` further along takes back. */
export const HUNDREDTHS: Factors = { ...NONE, all: 100, tens: HUNDREDTH };

/** Says what is known of a number's scale and of the factors written on it. */
export interface Scaled {
	scale: Scale;
	/** Says an option or a written factor states the scale; else the name does, or nothing. */
	stated?: true;
	by?: Factors;
	/** Holds the scale it had before it was made whole by hand. */
	made?: Scale;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-9;
const isPower = (n: number) => near(n, 10 ** Math.round(Math.log10(n)));

/** Gives the factors of a written number. */
export function factorOf(n: number, divides: boolean): Factors {
	const size = Math.abs(n);
	const power = isPower(size);
	if (!divides) return { ...NONE, all: size, up: power ? size : 1, percent: n };
	const tens = size % 100 ? 1 : 100;
	return {
		all: 1 / size,
		tens: power ? Math.max(size, 1) : tens,
		up: power && size < 1 ? 1 / size : 1,
		percent: power ? 1 : NaN
	};
}

/** Holds what dividing by a column does: a percentage isn't written so. */
export const BY_COLUMN: Factors = { ...NONE, percent: NaN };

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
	const was = m.by ?? NONE;
	const by: Factors = {
		all: was.all * f.all,
		tens: was.tens * f.tens,
		up: was.up * f.up,
		percent: was.percent * f.percent
	};
	const { made } = m;
	const from = written(made ?? m.scale);
	// Whole by hand, and multiplied back: a percentage took the hundred, or `/ 100 * 100`.
	if (made !== undefined && near(by.all * from, 1))
		return { ...settled(m), scale: made };
	if (made === undefined && from !== 1 && near(by.all, from))
		return { ...settled(m), scale: 1, made: m.scale, stated: true };
	return { ...m, by };
}

/** Tells whether an amount may be whole or not by the factors written on it. */
export const isUnsure = ({ scale, by }: Scaled): boolean =>
	!!by
	&& written(scale) !== 1
	&& by.tens > 1 + 1e-9
	&& !(near(by.tens, 100) && Number.isInteger(by.percent));

/** Gives the scale a number is in by the factors written on it, where it is that of one of `others`. */
export function meeting<T extends Scaled>(m: T, others: readonly Scale[]): T {
	if (!m.by) return m;
	const from = written(m.scale);
	const { all, up } = m.by;
	const found = others
		.map(written)
		.find((s) => s !== from && (near(from / up, s) || near(from / all, s)));
	return found === undefined
		? m
		: { ...settled(m), scale: found, stated: true };
}
