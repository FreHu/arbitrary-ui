// The words a Diagram box says about itself and its rows: what a box is, what a field's values
// look like, how many of a box's objects hold a field.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { numberFormat } from '@arbitrary-ui/core/i18n/intl';

import type { Field } from '@arbitrary-ui/core/infer/structure';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import type { Box } from './structure-layout';

/** Writes a count the way the page writes numbers. */
export type Counter = (x: number) => string;

/** Writes what a box is, after its key: `object`, `100,000 items`, `map · 1,042 keys`. */
export function headline(box: Box, n: Counter): string {
	const s = box.shape;
	if (s.kind === 'list')
		return t('structure.items', { count: s.items, n: n(s.items) });
	if (s.kind === 'map')
		return t('structure.mapKeys', { count: s.keys, n: n(s.keys) });
	return s.count > 1
		? t('structure.objects', { count: s.count, n: n(s.count) })
		: t('structure.object');
}

/** Colors a row's values by what they are, as code is colored: numbers, true or false, dates, a few words. */
export function valueClass(f: Field) {
	const v = f.values;
	if (v.number && !v.string && !v.boolean) return 'number';
	if (v.boolean && !v.string && !v.number) return 'boolean';
	if (v.dates) return 'date';
	if (v.string && v.top && v.top.size <= 5) return 'string';
	return '';
}

/** Describes what a field's values look like: its types, and a range or a few values. */
export function summary(
	f: Field,
	key: string | undefined,
	n: Counter,
	format: FormatOptions
): string {
	const v = f.values;
	const parts: string[] = [];
	if (f.object)
		parts.push(
			t('structure.fields', {
				count: f.object.fields.size,
				n: n(f.object.fields.size)
			})
		);
	if (f.list)
		parts.push(
			t('structure.items', { count: f.list.items, n: n(f.list.items) })
		);
	if (f.map)
		parts.push(t('structure.mapKeys', { count: f.map.keys, n: n(f.map.keys) }));
	// One value says itself; several are described, not listed: a list of names or titles doesn't
	// fit a box's row. A short list of categories shows as chips instead (chipsOf).
	const one = v.top?.size === 1 ? [...v.top.keys()][0] : undefined;
	if (v.string) {
		if (v.dates) parts.push(t('structure.dates'));
		else if (one !== undefined && v.number === 0 && v.boolean === 0)
			parts.push(one);
		else
			parts.push(
				v.minLength === v.maxLength
					? t('structure.textOf', {
							count: v.minLength!,
							n: n(v.minLength!)
						})
					: t('structure.text', {
							min: n(v.minLength!),
							max: n(v.maxLength!)
						})
			);
	}
	// Numbers read as in the preview: a port, year or id unseparated.
	const plain =
		v.number > 0
		&& key !== undefined
		&& formatValue(key, v.min, v.sample?.parent, format).kind === 'plain';
	const few = fewNumbers(v);
	const texts = (xs: (number | bigint)[]) =>
		plain ? xs.map(String) : numberTexts(xs, format.locale);
	if (few) parts.push(texts(few).join(' · '));
	else if (v.number) {
		const [min, max] = rangeTexts(v, format.locale, plain);
		parts.push(min === max ? min : t('structure.range', { min, max }));
	}
	// One boolean says itself, as one text or number does.
	const sampled = v.sample?.value;
	if (v.boolean === 1 && typeof sampled === 'boolean')
		parts.push(String(sampled));
	else if (v.boolean) parts.push(t('structure.booleans'));
	if (v.null) parts.push('null');
	// Only where some values repeat: "6 unique" of 6 says nothing.
	if (!few && v.top && v.top.size > 1 && v.top.size < v.string + v.number)
		parts.push(
			t('structure.distinct', { count: v.top.size, n: n(v.top.size) })
		);
	return parts.join(' · ');
}

/** Most numbers a field may hold to be listed rather than given as a range. */
const FEW_NUMBERS = 3;

/**
 * Lists a numbers-only field's values in order where there are two or three: two ports are two
 * ports, not every number between them.
 */
function fewNumbers(v: Field['values']): (number | bigint)[] | undefined {
	if (!v.number || v.string || !v.top) return undefined;
	if (v.top.size < 2 || v.top.size > FEW_NUMBERS) return undefined;
	return [...v.top.keys()]
		.map(numberOfKey)
		.sort((a, b) => Number(a > b) - Number(a < b));
}

/** Reads a number back from its text in `top`: an integer past 2^53 as a bigint, so it stays exact. */
const numberOfKey = (s: string): number | bigint => {
	const n = Number(s);
	return /^-?\d+$/.test(s) && !Number.isSafeInteger(n) ? BigInt(s) : n;
};

/**
 * Writes numbers in the locale with the fewest decimals, 3 at least, that keep different numbers
 * apart and show none but 0 as 0: a range from 0.0001 to 0.0004 isn't "0 to 0". Integers past 2^53
 * are written exactly.
 */
export function numberTexts(
	xs: (number | bigint)[],
	locale: string | undefined
): string[] {
	const distinct = new Set(xs).size;
	for (let places = 3; ; places++) {
		const f = numberFormat(locale, { maximumFractionDigits: places });
		const out = xs.map((x) => f.format(x));
		const zero = f.format(0);
		const told =
			new Set(out).size === distinct
			&& out.every((s, i) => Number(xs[i]) === 0 || s !== zero);
		if (told || places >= MOST_PLACES) return out;
	}
}

/** Stops numberTexts here: Intl takes at most 100 decimals, and past 20 nobody reads them. */
const MOST_PLACES = 20;

/** Writes a field's smallest and largest number (numberTexts); `plain` as written, unseparated. */
export function rangeTexts(
	v: Field['values'],
	locale: string | undefined,
	plain = false
): [string, string] {
	const ends = [v.min!, v.max!];
	const [min, max] = plain ? ends.map(String) : numberTexts(ends, locale);
	return [min, max];
}

/** Gives the share of the box's objects holding a field, where not all do. */
export function fill(f: Field, over: number, percent: Intl.NumberFormat) {
	if (f.count >= over) return undefined;
	// A rare field isn't 0%.
	return f.count / over < 0.01
		? `<${percent.format(0.01)}`
		: percent.format(f.count / over);
}
