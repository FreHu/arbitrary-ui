// Works a formula out over a table's items: a column's values, or the items a condition keeps. A
// formula that fails for one item fails for that item only; one that runs past its time budget
// stops, and says so. `since()` reads the item before in time order, so it's worked out over the
// whole table first.
import type { Row } from '../shape';
import type { Formula, SinceWindow } from './compile';
import {
	asData,
	asDate,
	asMoney,
	compare,
	DateReading,
	Day,
	DAY_MS,
	Duration,
	FormulaFault,
	isBlank,
	kindOf,
	Moment,
	Money,
	Reading,
	typed
} from './values';

/** Holds how long a formula may run over a whole table, in ms, before it stops. */
export const FORMULA_BUDGET_MS = 2000;

/** Says what an amount counts in, by its item: a currency, and how many of its units make one of the currency's. */
export type AmountIn = (
	cells: Record<string, unknown>
) => Pick<Money, 'currency' | 'per'> | undefined;

/** Checks the clock every this many items. */
const CLOCK_EVERY = 1024;

export interface FormulaRun {
	/** Maps an item's place to why the formula failed for it. */
	errors: Map<number, FormulaFault>;
	/** Says the formula ran past its budget; items after the last one worked out have no value. */
	stopped: boolean;
}

/**
 * Works a formula out for every item: one value per item as data holds it, null where it failed,
 * and what the values are (a duration is held in ms, so only this says it's one): `any` where they differ.
 * `given` keeps each value as the formula gave it, for a later formula to read: a duration stays one.
 */
export function computeColumn(
	rows: readonly Row[],
	formula: Formula,
	budgetMs = FORMULA_BUDGET_MS,
	/** Gives what a bare number of the result counts in, for an item: the amount the formula would have given. */
	amountIn?: AmountIn
): FormulaRun & {
	values: unknown[];
	given: unknown[];
	kind: ResultKind;
	/** Says what the values count as: `kind`, but for cells handed on as text, what they show (`duration`). */
	counts: ResultKind;
} {
	const values: unknown[] = new Array<unknown>(rows.length).fill(null);
	const given: unknown[] = new Array<unknown>(rows.length).fill(null);
	let kind: ResultKind | undefined;
	let counts: ResultKind | undefined;
	/** Counts the cells handed on as they are: text to the table, an amount to whatever counts. */
	let handed = 0;
	let filled = 0;
	/** Holds the ways the dates handed on are written; a date the formula made, or in ISO 8601, is one of them. */
	const ways = new Set<string>();
	/** Counts the amounts given, and the plain numbers beside them. */
	let money = 0;
	let bare = 0;
	const run = overRows(rows, formula, budgetMs, (i, v) => {
		values[i] = asData(v);
		given[i] = v ?? null;
		if (isBlank(v)) return;
		filled++;
		// A cell that shows a date goes on as the data has it.
		if (v instanceof Reading && !(v instanceof DateReading)) handed++;
		if (typeof v === 'number') bare++;
		if (typeof v === 'object' && asMoney(v)) money++;
		if (v instanceof DateReading) {
			ways.add(v.way ?? 'text');
		} else if (asDate(v)) ways.add('date');
		const k = resultKind(v);
		kind = kind === undefined || kind === k ? k : 'any';
		const c = kindOf(typed(v)) as ResultKind;
		counts = counts === undefined || counts === c ? c : 'any';
	});
	// `took > 1h ? took : 1h` gives a cell or a length: a column has one kind, so the cells give theirs too.
	if (handed && handed < filled && counts !== 'any') {
		kind = counts;
		given.forEach((v, i) => {
			if (v instanceof Reading) values[i] = asData((given[i] = typed(v)));
		});
	}
	// `max(order_date, paid_on)` gives `20240212` or a date: a column of dates stays one, whichever cell each is from.
	if (ways.size > 1) {
		const kinds = new Set<string>();
		given.forEach((v, i) => {
			if (v instanceof DateReading && v.counts)
				values[i] = asData((given[i] = v.date));
			if (!isBlank(given[i])) kinds.add(kindOf(asDate(given[i]) ?? given[i]));
		});
		kind = counts = kinds.size === 1 ? ([...kinds][0] as ResultKind) : 'any';
	}
	// `paid ? amount : 0` where the item has no amount: nothing beside the 0 says it is one, but the formula does.
	if (amountIn && bare) {
		let left = 0;
		given.forEach((v, i) => {
			if (typeof v !== 'number') return;
			const like = amountIn(rows[i].cells);
			if (like)
				values[i] = asData((given[i] = new Money(v, like.currency, like.per)));
			else left++;
		});
		if (!left && money + bare === filled) kind = counts = 'money';
	}
	return {
		values,
		given,
		kind: kind ?? 'any',
		counts: counts ?? 'any',
		...run
	};
}

/** Names what a formula gives, for formatting its column. */
export type ResultKind =
	| 'number'
	| 'text'
	| 'boolean'
	| 'day'
	| 'moment'
	| 'duration'
	| 'money'
	| 'list'
	| 'record'
	| 'any';

const resultKind = (v: unknown): ResultKind => {
	if (v instanceof DateReading)
		return typeof v.given === 'string' ? 'text' : 'number';
	if (v instanceof Reading) return v.adds ? 'text' : 'number';
	const k = kindOf(v);
	return k === 'empty' ? 'any' : (k as ResultKind);
};

/**
 * Keeps the items a condition holds for. An empty answer keeps none; an item it fails for isn't
 * kept and counts as an error, and so does a value that isn't true or false.
 */
export function keepRows(
	rows: readonly Row[],
	formula: Formula,
	budgetMs = FORMULA_BUDGET_MS
): FormulaRun & { kept: Row[] } {
	const kept: Row[] = [];
	const run = overRows(rows, formula, budgetMs, (i, v, errors) => {
		if (v === true) kept.push(rows[i]);
		else if (v !== false && !isBlank(v))
			errors.set(i, new FormulaFault('not_a_condition', { found: typeof v }));
	});
	return { kept, ...run };
}

function overRows(
	rows: readonly Row[],
	formula: Formula,
	budgetMs: number,
	take: (i: number, v: unknown, errors: Map<number, FormulaFault>) => void
): FormulaRun {
	const errors = new Map<number, FormulaFault>();
	const end = performance.now() + budgetMs;
	for (const w of formula.windows) fillWindow(w, rows, errors);
	for (let i = 0; i < rows.length; i++) {
		if (i % CLOCK_EVERY === CLOCK_EVERY - 1 && performance.now() > end)
			return { errors, stopped: true };
		let v: unknown;
		try {
			v = formula.run(rows[i].cells, i);
		} catch (e) {
			if (!(e instanceof FormulaFault)) throw e;
			errors.set(i, e);
			continue;
		}
		take(i, v, errors);
	}
	return { errors, stopped: false };
}

/** Works out a `since()` over the table: each item's time since the one before it, in time order. */
function fillWindow(
	w: SinceWindow,
	rows: readonly Row[],
	errors: Map<number, FormulaFault>
) {
	const at: unknown[] = rows.map((r, i) => {
		try {
			const read = w.at(r.cells);
			if (isBlank(read)) return null;
			const v = asDate(read) ?? typed(read);
			// Only a day or a moment has a time order: anything else fails this item, not the table.
			if (!(v instanceof Day) && !(v instanceof Moment))
				throw new FormulaFault('wrong_kinds', {
					op: 'since',
					needs: 'day',
					left: kindOf(v)
				});
			return v;
		} catch (e) {
			if (!(e instanceof FormulaFault)) throw e;
			errors.set(i, e);
			return null;
		}
	});
	const order = at
		.map((v, i) => i)
		.filter((i) => at[i] !== null)
		.sort((a, b) => compare(at[a], at[b], 'since'));
	const byIndex: (Duration | null)[] = new Array<Duration | null>(
		rows.length
	).fill(null);
	for (let k = 1; k < order.length; k++) {
		const gap = timeOf(at[order[k]]) - timeOf(at[order[k - 1]]);
		byIndex[order[k]] = new Duration(gap);
	}
	w.byIndex = byIndex;
}

const timeOf = (v: unknown): number => {
	if (v instanceof Moment) return v.ms;
	if (v instanceof Day) return v.n * DAY_MS;
	throw new FormulaFault('wrong_kinds', {
		op: 'since',
		needs: 'day',
		left: kindOf(v)
	});
};
