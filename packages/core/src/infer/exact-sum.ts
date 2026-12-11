// Sums a column the way a person adding up its cells would: the decimals as written, 0.1 + 0.2 is 0.3,
// integers past 2^53 exact. A plain floating-point sum drifts (100k prices of two decimals came to
// 49999499.99999999, not 49999500), and cutting the drift at a fixed decimal loses small amounts.
import { amountOf } from './guards';
import { losesDigits, type DecimalText } from './values/written-digits';

/** Holds the most decimal places a sum is rounded back to: a double's 17 significant digits. */
const MAX_PLACES = 17;

/**
 * Returns how many decimal places `n` is written with, at least `from`: the fewest `p` that give `n` back
 * from `round(n × 10^p) / 10^p`, which is how a number read from text with p places comes back. Starts
 * at `from`, so across a column it costs about one check a value. Past MAX_PLACES (`1e-20`), Infinity:
 * no rounding gives it back.
 */
export function placesOf(n: number, from = 0): number {
	for (let p = from; p <= MAX_PLACES; p++)
		if (Math.round(n * 10 ** p) / 10 ** p === n) return p;
	return Infinity;
}

/**
 * Adds numbers as the decimals they're written as. Integers add exactly, as a bigint once the total
 * passes 2^53 or a value is one. Decimals add with Neumaier's compensated sum, within a unit in the last
 * place of the true total, then round to the most places a value has: the exact decimal total, as
 * long as it scaled to those places fits a double's integers (past that, the compensated total).
 */
export function exactSum(nums: (number | bigint)[]): number | bigint {
	let places = 0;
	let whole = true;
	let big = false;
	for (const n of nums)
		if (typeof n === 'bigint') big = true;
		else if (!Number.isInteger(n)) {
			whole = false;
			if (places !== Infinity) places = placesOf(n, places);
		}
	if (whole) return integerSum(nums, big);
	// A bigint among decimals: the decimals' sum is what's exact; the bigint joins as a double.
	let sum = 0;
	let c = 0;
	for (const v of nums) {
		const x = Number(v);
		const t = sum + x;
		c += Math.abs(sum) >= Math.abs(x) ? sum - t + x : x - t + sum;
		sum = t;
	}
	sum += c;
	if (places === Infinity) return sum;
	const f = 10 ** places;
	const scaled = Math.round(sum * f);
	return Number.isSafeInteger(scaled) ? scaled / f : sum;
}

/** Adds integers exactly: as numbers while the total stays within 2^53, else as a bigint. */
function integerSum(nums: (number | bigint)[], big: boolean): number | bigint {
	if (!big) {
		let sum = 0;
		for (const n of nums) sum += n as number;
		if (Number.isSafeInteger(sum)) return sum;
	}
	let sum = 0n;
	for (const n of nums) sum += BigInt(n);
	return sum >= Number.MIN_SAFE_INTEGER && sum <= Number.MAX_SAFE_INTEGER
		? Number(sum)
		: sum;
}

/**
 * Reads an amount to sum exactly: a number, a bigint, or a string of plain digits (amountOf), an integer
 * string past 2^53 as a bigint so it stays exact.
 */
export function exactAmountOf(v: unknown): number | bigint | undefined {
	if (typeof v === 'bigint') return v;
	const n = amountOf(v);
	if (n === undefined || typeof v !== 'string' || Number.isSafeInteger(n))
		return n;
	const s = v.trim();
	return /^-?\d+$/.test(s) ? BigInt(s) : n;
}

/** Reads a decimal's text (`-12.5`, `1e-7`, `3.25E+2`) as its digits and how many of them follow the point. */
function scaledOf(text: string): [digits: bigint, scale: number] | undefined {
	const m = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
	if (!m || !(m[2] || m[3])) return undefined;
	const [, sign, whole = '', fraction = '', exp = '0'] = m;
	let scale = fraction.length - Number(exp);
	let digits = whole + fraction || '0';
	if (scale < 0) {
		digits += '0'.repeat(-scale);
		scale = 0;
	}
	return [BigInt(sign + digits), scale];
}

/**
 * Adds decimals given as their text exactly, at the most places any has: for numbers whose written
 * digits a double doesn't hold all of (written-digits.ts). Returns the total as a number where a double
 * holds it exactly, else as its text, digit for digit.
 */
export function sumOfDecimalTexts(texts: string[]): number | DecimalText {
	const read = texts.map(scaledOf).filter((r) => r !== undefined);
	const scale = Math.max(0, ...read.map(([, s]) => s));
	let total = 0n;
	for (const [d, s] of read) total += d * 10n ** BigInt(scale - s);
	const negative = total < 0n;
	const all = (negative ? -total : total).toString().padStart(scale + 1, '0');
	const point = all.length - scale;
	const text =
		`${negative ? '-' : ''}${all.slice(0, point)}${scale ? `.${all.slice(point)}` : ''}`
			.replace(/(\.\d*?)0+$/, '$1')
			.replace(/\.$/, '') as DecimalText;
	const n = Number(text);
	return losesDigits(text, n) ? text : n;
}

/**
 * Adds numbers as exactSum does, and a column mixing integers past 2^53 with decimals exactly too: as
 * their text (sumOfDecimalTexts), where exactSum would add the big integer as a double. A double's
 * shortest text (`String`) is the number as written in a file.
 */
export function exactTotal(
	nums: (number | bigint)[]
): number | bigint | DecimalText {
	const mixed =
		nums.some((n) => typeof n === 'bigint')
		&& nums.some((n) => typeof n === 'number' && !Number.isInteger(n));
	return mixed ? sumOfDecimalTexts(nums.map(String)) : exactSum(nums);
}

/** Sums the amounts among `values` exactly (exactSum); undefined when there are none. */
export function sumOfAmounts(values: unknown[]): number | bigint | undefined {
	const nums: (number | bigint)[] = [];
	for (const v of values) {
		const n = exactAmountOf(v);
		if (n !== undefined) nums.push(n);
	}
	return nums.length ? exactSum(nums) : undefined;
}
