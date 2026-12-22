// Lists the functions a formula may call, and what each takes and gives. The list is fixed: with no
// functions of the reader's own, whether a call takes a list whole or reads each item
// (`lines[].sku.lower()`) never depends on anything but this file.

/** Names what a value holds, as far as a formula needs to know. */
export type ScalarKind =
	| 'number'
	| 'text'
	| 'boolean'
	| 'day'
	| 'moment'
	| 'duration'
	| 'money'
	| 'any';

/** Names what a function's first value may be: `date` is a day or a moment, `value` anything. */
export type Takes = 'text' | 'number' | 'date' | 'money' | 'list' | 'value';

/** Names what a function gives: a kind, the kind it was given (`same`), a list's item kind (`item`), or a list of texts (`texts`). */
export type Gives = ScalarKind | 'same' | 'item' | 'texts';

export interface FormulaFunction {
	name: string;
	group: 'text' | 'number' | 'list' | 'date' | 'empty' | 'money';
	/** Lists what its first value may be; empty when it takes none (`today()`). */
	takes: readonly Takes[];
	/** Names the values after the first, for the signature. */
	more: readonly string[];
	/** Counts how many of `more`, from the end, may be left out. */
	optional?: number;
	/** Tells whether any number of values may follow (`firstOf(a, b, c)`). */
	variadic?: boolean;
	gives: Gives;
}

const fn = (
	name: string,
	group: FormulaFunction['group'],
	takes: readonly Takes[],
	gives: Gives,
	more: readonly string[] = [],
	extra: Partial<FormulaFunction> = {}
): FormulaFunction => ({ name, group, takes, more, gives, ...extra });

const TEXT = ['text'] as const;
const NUMBER = ['number', 'money'] as const;
const DATE = ['date'] as const;
const LIST = ['list'] as const;

export const FUNCTIONS: readonly FormulaFunction[] = [
	fn('lower', 'text', TEXT, 'text'),
	fn('upper', 'text', TEXT, 'text'),
	fn('trim', 'text', TEXT, 'text'),
	fn('length', 'text', TEXT, 'number'),
	fn('contains', 'text', TEXT, 'boolean', ['part']),
	fn('startsWith', 'text', TEXT, 'boolean', ['start']),
	fn('endsWith', 'text', TEXT, 'boolean', ['end']),
	fn('replace', 'text', TEXT, 'text', ['find', 'with']),
	fn('split', 'text', TEXT, 'texts', ['separator']),
	fn('matches', 'text', TEXT, 'boolean', ['pattern']),
	fn('fill', 'text', TEXT, 'text', ['item', 'texts'], { optional: 1 }),
	fn('string', 'text', ['value'], 'text'),
	fn('round', 'number', NUMBER, 'same', ['decimals'], { optional: 1 }),
	fn('floor', 'number', NUMBER, 'same'),
	fn('ceil', 'number', NUMBER, 'same'),
	fn('abs', 'number', NUMBER, 'same'),
	fn('sum', 'list', LIST, 'item'),
	fn('count', 'list', LIST, 'number'),
	fn('avg', 'list', LIST, 'item'),
	fn('min', 'list', ['list', 'number', 'money', 'date'], 'item', ['more'], {
		variadic: true,
		optional: 1
	}),
	fn('max', 'list', ['list', 'number', 'money', 'date'], 'item', ['more'], {
		variadic: true,
		optional: 1
	}),
	fn('first', 'list', LIST, 'item'),
	fn('last', 'list', LIST, 'item'),
	fn('join', 'list', LIST, 'text', ['separator'], { optional: 1 }),
	fn('any', 'list', LIST, 'boolean'),
	fn('all', 'list', LIST, 'boolean'),
	fn('none', 'list', LIST, 'boolean'),
	fn('date', 'date', ['text', 'date'], 'day'),
	fn('today', 'date', [], 'day'),
	fn('now', 'date', [], 'moment'),
	fn('addDays', 'date', DATE, 'same', ['days']),
	fn('addMonths', 'date', DATE, 'same', ['months']),
	fn('startOfWeek', 'date', DATE, 'day'),
	fn('startOfMonth', 'date', DATE, 'day'),
	fn('startOfYear', 'date', DATE, 'day'),
	fn('year', 'date', DATE, 'number'),
	fn('month', 'date', DATE, 'number'),
	fn('day', 'date', DATE, 'number'),
	fn('weekday', 'date', DATE, 'number'),
	fn('since', 'date', DATE, 'duration'),
	fn('firstOf', 'empty', ['value'], 'same', ['more'], { variadic: true }),
	fn('kindOf', 'empty', ['value'], 'text'),
	fn('has', 'empty', ['value'], 'boolean', ['field']),
	fn('amount', 'money', ['money'], 'number'),
	fn('currency', 'money', ['money'], 'text')
];

const BY_NAME = new Map(FUNCTIONS.map((f) => [f.name, f]));

/** Finds a function by its name as written; names are case-sensitive. */
export const formulaFunction = (name: string) => BY_NAME.get(name);

/** Tells whether a function takes a list as a whole, rather than reading each of its items. */
export const takesList = (f: FormulaFunction) => f.takes.includes('list');

/** Decides whether a function's first value may hold this kind. */
export function accepts(f: FormulaFunction, kind: ScalarKind): boolean {
	if (kind === 'any') return f.takes.length > 0 && !takesListOnly(f);
	return f.takes.some(
		(t) =>
			t === 'value'
			|| t === kind
			|| (t === 'date' && (kind === 'day' || kind === 'moment'))
	);
}

const takesListOnly = (f: FormulaFunction) =>
	f.takes.length === 1 && f.takes[0] === 'list';

/** Writes a function's signature as the completion list shows it: `round(value, decimals?)`. */
export function signature(f: FormulaFunction): string {
	if (!f.takes.length) return `${f.name}()`;
	const first = f.takes.includes('list') ? 'list' : 'value';
	const more = f.more.map((m, i) =>
		i >= f.more.length - (f.optional ?? 0) ? `${m}?` : m
	);
	return `${f.name}(${[first, ...more].join(', ')}${f.variadic ? ', …' : ''})`;
}
