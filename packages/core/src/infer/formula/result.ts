// Says what the column of a formula is, from what its values came out as and what its numbers mean (meaning.ts): its
// kind, its unit, and the options it shows with, which name the column it reads as. Where every value is of that type,
// the cells hold plain numbers, as the file counts them. Where they aren't, each cell says itself what it is: an
// amount with its currency, `8%` beside 1200.
import { SOURCE_UNITS, type FieldOptions } from '../aui-options';
import { isOneOf, isPlainObject } from '../guards';
import { wordsOf } from '../keys';
import type { Row } from '../shape';
import {
	currencyFor,
	namesAmount,
	scaleIn,
	statesScale
} from '../values/money';
import { certain, multiplierOf } from '../values/multiplier';
import { unitKind } from '../values/unit-table';
import { wordOfUnit } from '../values/units';
import { scaleAt } from './by-hand';
import type { Meaning } from './meaning';
import type { ResultKind } from './run';
import type { Counted } from './units';
import { asData, Money } from './values';

/** Lists the options that say what a column's own values mean and how they look, for a formula that hands them on. */
const OF_VALUES = [
	...(['format', 'currency', 'multiplier', 'sourceUnit'] as const),
	...(['sourceClock', 'sourceZone', 'sourceDecimals', 'decimals'] as const),
	...(['dateFormat', 'unread', 'years', 'as', 'maxDecimals'] as const)
] satisfies readonly (keyof FieldOptions)[];

/** Holds what a formula's numbers came to. */
export interface Amounts {
	/** Holds each value as the table's cell has it. */
	cells: unknown[];
	/** Holds each value as a formula that reads the column takes it. */
	given: unknown[];
	/** Holds each value as `expr` tells it: an amount with its currency, as the file counts it. */
	said: unknown[];
	/** Holds the options the column shows with. */
	options: FieldOptions;
	kind: ResultKind;
	/** Says what the numbers of the column mean to a formula that reads it. */
	meaning: Meaning;
}

const data = ({ amount, currency }: Money, scale = 1) => ({
	amount: scale === 1 ? amount : certain(amount * scale),
	currency
});

/** Gives a value as data holds it, its amounts whole: a list, or a value alone, has no column to say what they count in. */
export function whole(v: unknown, meaning: Meaning | undefined): unknown {
	if (Array.isArray(v)) return v.map((x) => whole(x, meaning));
	return v instanceof Money
		? data(v, scaleAt(meaning?.scale ?? 1, v.currency))
		: asData(v);
}

/** Works out the cells of a formula's column, and the options that say what they mean. */
export function amountsOf(
	run: { given: readonly unknown[]; values: readonly unknown[] },
	rows: readonly Row[],
	kind: ResultKind,
	meaning: Meaning
): Amounts {
	const { scale, as, own } = meaning;
	const values = run.values.map((v, i) =>
		Array.isArray(run.given[i]) ? whole(run.given[i], meaning) : v
	);
	const plain = { cells: values, given: [...run.given] };
	const hasMoney = run.given.some((v) => v instanceof Money);
	const base = baseOptions(meaning);
	const uniform =
		(hasMoney || (meaning.amount && statesScale(wordsOf('', base))))
		&& !meaning.mixed
		&& as !== undefined
		&& scaled(run.given, rows, meaning, base);
	if (hasMoney && !uniform) {
		// Each amount says itself what it is, whole.
		let places = 0;
		const wholes = run.given.map((v) => {
			if (!(v instanceof Money)) return v;
			const times = scaleAt(scale, v.currency);
			places = Math.max(places, v.places - Math.round(Math.log10(times)));
			const { amount, currency } = data(v, times);
			return new Money(amount, currency, v.places);
		});
		const cells = wholes.map((v, i) =>
			v instanceof Money ? data(v) : values[i]
		);
		return {
			cells,
			said: cells,
			given: wholes,
			kind,
			options: { maxDecimals: places },
			meaning: { scale: 1, amount: true, ...(meaning.mixed && { mixed: true }) }
		};
	}
	if (!uniform) {
		const options: FieldOptions = {
			...(typeof scale === 'number' && scale !== 1 && { multiplier: scale }),
			// Its own values show as the column they are from; a length worked out is in milliseconds.
			...(own && as && kind !== 'duration' && base)
		};
		return { ...plain, said: plain.cells, kind, options, meaning };
	}
	let places = 0;
	let filled = 0;
	let money = 0;
	const words = wordsOf('', uniform);
	const given = run.given.map((v, i) => {
		if (v === null || v === undefined) return v;
		filled++;
		if (typeof v === 'number') {
			const currency =
				uniform.currency?.toUpperCase() ?? currencyFor(words, rows[i].cells);
			if (!currency) return v;
			money++;
			return new Money(v, currency);
		}
		if (!(v instanceof Money)) return v;
		money++;
		places = Math.max(
			places,
			v.places - Math.round(Math.log10(scaleAt(scale, v.currency)))
		);
		return v;
	});
	const kinds: ResultKind = money ? 'any' : kind;
	return {
		given,
		cells: given.map((v, i) => (v instanceof Money ? v.amount : values[i])),
		said: given.map((v, i) => (v instanceof Money ? data(v) : values[i])),
		kind: money && money === filled ? 'money' : kinds,
		options: {
			...uniform,
			...(money && !own && { maxDecimals: Math.max(places, 0) })
		},
		meaning
	};
}

/** Gives the options that make a column read as the one `meaning` names. */
function baseOptions({ as, own }: Meaning): FieldOptions {
	const from = as?.options;
	const kept: Partial<Record<keyof FieldOptions, unknown>> = {};
	for (const o of own ? OF_VALUES : (['currency', 'multiplier'] as const))
		if (from?.[o] !== undefined) kept[o] = from[o];
	return { ...(kept as FieldOptions), as: from?.as ?? as?.name };
}

/**
 * Gives the options under which every amount reads in its own currency and scale from the item it is in, with the
 * scale stated where the name doesn't say it; undefined where no such options are.
 */
function scaled(
	given: readonly unknown[],
	rows: readonly Row[],
	{ scale, stated }: Meaning,
	base: FieldOptions
): FieldOptions | undefined {
	const words = wordsOf('', base);
	let named = true;
	for (const [i, v] of given.entries()) {
		if (isPlainObject(v) && !(v instanceof Money)) return undefined;
		if (!(v instanceof Money) && typeof v !== 'number') continue;
		const { cells } = rows[i];
		const currency = base.currency?.toUpperCase() ?? currencyFor(words, cells);
		if (v instanceof Money && currency !== v.currency) return undefined;
		named &&= scaleIn(words, cells, base) === scaleAt(scale, currency);
	}
	if (!namesAmount(words, base)) return undefined;
	if (named && !(stated && base.multiplier === undefined && scale === 1))
		return base;
	if (typeof scale === 'number') return { ...base, multiplier: scale };
	return named ? base : undefined;
}

/** Gives the options that say what a formula's numbers count in, where the name of its column says nothing. */
export function unitOptions(
	kind: ResultKind,
	counted: Counted | undefined
): FieldOptions {
	// A span a formula works out is in milliseconds already, whatever its inputs counted in.
	if (kind !== 'number' || !counted || counted.span) return {};
	const { unit, sure, by } = counted;
	// These units show by the format alone. Past a product it may be an amount: 1200 times a rate.
	const shows = unitKind(unit);
	const byFormat = shows === 'percent' || shows === 'bytes';
	// A unit no option names shows as in a column whose name ends in it.
	const word =
		sure && by === undefined && shows && shows !== 'time' && !byFormat
			? wordOfUnit(unit)
			: undefined;
	return {
		...(word !== undefined && { as: `figure_${word}` }),
		...(isOneOf(SOURCE_UNITS, unit) && { sourceUnit: unit }),
		...(sure
			&& by === undefined
			&& unit !== 'bp'
			&& byFormat && {
				format: shows
			})
	};
}

/** Gives a cell of a formula's column as a copy of the data holds it: an amount whole, with its currency where it has one. */
export function leaving(
	v: unknown,
	cells: Record<string, unknown>,
	options: FieldOptions | undefined
): unknown {
	if (typeof v !== 'number' || options?.as === undefined) return v;
	const words = wordsOf('', options);
	if (!namesAmount(words, options)) return v;
	const currency = options.currency?.toUpperCase() ?? currencyFor(words, cells);
	const amount = certain(v * scaleIn(words, cells, options));
	return currency ? { amount, currency } : amount;
}

/** Says how much one number of a formula's column stands for, for `expr`: by currency where they differ. */
export function scaleSaid({
	said,
	meaning,
	options
}: Amounts): number | Record<string, number> | undefined {
	const { scale } = meaning;
	if (typeof scale === 'number') {
		if (options.as === undefined && !said.some(isPlainObject))
			return multiplierOf(options);
		return scale === 1 ? undefined : scale;
	}
	const by: Record<string, number> = {};
	for (const v of said)
		if (isPlainObject(v) && typeof v.currency === 'string')
			by[v.currency] = scaleAt(scale, v.currency);
	const [first, ...others] = Object.values(by);
	return others.some((s) => s !== first) ? by : first;
}
