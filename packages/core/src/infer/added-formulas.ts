// Offers the columns a column's menu adds by a formula: a list's total, count and span, a date's time
// since the item before and until another date. Each is written out as the formula `compute` holds,
// so the reader can open and change it like any other.
import { amountOf, isPlainObject } from './guards';
import { filledSample } from './sample.svelte';
import { nameInFormula } from './formula/names';
import type { Row } from './shape';
import { toDate } from './values/dates';

/** Describes a column a formula would add, before it's named: what it works out, from where. */
export type FormulaOffer =
	| { of: 'sum' | 'span'; list: string[]; field: string[] }
	| { of: 'count'; list: string[] }
	| { of: 'since'; column: string }
	| { of: 'between'; from: string; to: string };

/** Writes a path for a formula, each name as a formula needs it: `order.lines`. */
const pathText = (parts: readonly string[]) =>
	parts.map(nameInFormula).join('.');

/** Writes the formula an offer stands for. */
export function offerFormula(o: FormulaOffer): string {
	switch (o.of) {
		case 'sum':
			return `sum(${pathText(o.list)}[].${pathText(o.field)})`;
		case 'count':
			return `count(${pathText(o.list)}[])`;
		case 'span': {
			const items = `${pathText(o.list)}[].${pathText(o.field)}`;
			return `max(${items}) - min(${items})`;
		}
		case 'since':
			return `since(${nameInFormula(o.column)})`;
		case 'between':
			return `${nameInFormula(o.to)} - ${nameInFormula(o.from)}`;
	}
}

/**
 * Reads a cell as the items brackets go through: a list, or a record of records keyed by id
 * (`{ "2.1": { … }, "2.2": { … } }`). A record of plain values is one item's fields, not items.
 */
function itemsIn(cell: unknown): unknown[] | undefined {
	if (Array.isArray(cell)) return cell;
	if (!isPlainObject(cell)) return undefined;
	const values = Object.values(cell);
	return values.length && values.every(isPlainObject) ? values : undefined;
}

/**
 * Lists what a formula can work out from a column of lists, or of records keyed by id: each amount
 * field's total, each date field's span from the earliest to the latest, and the items' count.
 * Sampled from the first rows that fill it.
 */
export function listOffers(
	rows: readonly Row[],
	column: string
): FormulaOffer[] {
	// Per field: whether every value seen is an amount, and whether every one is a date.
	const fields = new Map<string, { numeric: boolean; date: boolean }>();
	let lists = 0;
	for (const r of filledSample(rows, column)) {
		const items = itemsIn(r.cells[column]);
		if (!items) continue;
		lists++;
		for (const it of items.slice(0, 20)) {
			if (!isPlainObject(it)) continue;
			for (const [k, v] of Object.entries(it)) {
				if (v !== null && typeof v === 'object') continue;
				const seen = fields.get(k) ?? { numeric: true, date: true };
				if (v !== null) {
					seen.numeric &&= amountOf(v) !== undefined;
					seen.date &&= typeof v === 'string' && !!toDate(v);
				}
				fields.set(k, seen);
			}
		}
	}
	if (!lists) return [];
	const out: FormulaOffer[] = [];
	for (const [k, { numeric, date }] of fields) {
		if (numeric) out.push({ of: 'sum', list: [column], field: [k] });
		if (date) out.push({ of: 'span', list: [column], field: [k] });
	}
	out.push({ of: 'count', list: [column] });
	return out;
}

/** Lists what a formula can work out from a date column: the time since the item before, and until each other date column. */
export function dateOffers(
	column: string,
	otherDates: readonly string[]
): FormulaOffer[] {
	return [
		{ of: 'since', column },
		...otherDates
			.filter((o) => o !== column)
			.map((to): FormulaOffer => ({ of: 'between', from: column, to }))
	];
}
