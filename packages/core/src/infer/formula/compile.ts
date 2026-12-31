// Turns a formula into a function of an item, once: each part of the tree becomes a closure that
// calls its parts' closures, so running it over a table walks no tree and compiles no code (every
// host's policy forbids `eval`). What can be refused before any item is refused here: a mistake in
// the text, an unknown function, a call with the wrong number of values, a pattern that could
// freeze the page. What fails for one item fails for that item only (`FormulaFault`).
import { DAY_MS } from '../values/time-units';
import { chainOf, writtenNumber, type Chain, type Percents } from './paths';
import { own } from '../record';
import { keyWords } from '../keys';
import { currencyFor, rowCurrency } from '../values/money';
import { exactSum } from '../exact-sum';
import { certain } from '../values/multiplier';
import { isEmpty, isPlainObject } from '../guards';
import { oneLine, shorten } from '../shorten';
import { formulaFunction, takesList, type FormulaFunction } from './functions';
import type { FixedClock } from './fixed-clock';
import type { MeaningPlan } from './meaning';
import { isTimeStep } from '../values/unit-table';
import type { Bring, Meeting } from './units';
import { dayIn, LIBRARY, type Clock } from './library';
import { riskyPattern } from './patterns';
import { marksMany } from './shapes';
import {
	childrenOf,
	parseFormula,
	type BinaryOp,
	type Node,
	type NodeOf,
	type SyntaxProblem,
	UNIT_MS
} from './syntax';
import {
	asDate,
	asDay,
	asMoney,
	asNumber,
	asPair,
	compare,
	besideLength,
	countOf,
	DateReading,
	datesApart,
	Day,
	Duration,
	FormulaFault,
	meetTwoWays,
	pickedFrom,
	Reading,
	readsTwoWays,
	textIn,
	wrongKinds,
	isPercentText,
	kindOf,
	Moment,
	Money,
	workedOut,
	same,
	sameCurrency,
	typed
} from './values';

/** Names why a formula can't run at all. */
export type FormulaErrorCode =
	| 'syntax'
	| 'unknown_function'
	| 'arity'
	| 'all_needs_condition'
	| 'since_inside'
	| 'pattern_not_written'
	| 'unsafe_pattern';

export interface FormulaError {
	code: FormulaErrorCode;
	start: number;
	end: number;
	/** Holds the parser's problem, for `syntax`. */
	problem?: SyntaxProblem;
	/** Holds the function's name, for the codes about a call. */
	name?: string;
}

/** Says which day, and which moment, a formula that reads the clock was worked out for. */
export interface AsOf {
	day: string;
	moment?: Date;
}

export interface Formula {
	/** Works the formula out for one item; `index` is its place, for what reads the item before. */
	run(cells: Record<string, unknown>, index?: number): unknown;
	/** Lists the item's fields the formula reads at its top level. */
	reads: string[];
	/** Says what `today()` and `now()` stood for; absent when the formula doesn't read the clock. */
	asOf?: AsOf;
	/** Lists the `since()` calls, which need every item in time order before any item runs. */
	windows: SinceWindow[];
}

/** Holds a `since()` call: its value per item, worked out over the table, then read by item. */
export interface SinceWindow {
	/** Works out the moment `since` reads, for one item. */
	at(cells: Record<string, unknown>): unknown;
	/** Holds the time since the item before, in time order, by item place; set before the run. */
	byIndex?: (Duration | null)[];
}

export interface CompileOptions {
	/** Gives `today()`, as `yyyy-mm-dd`; by default the day `now` falls on in `timeZone`. */
	today?: string;
	/** Gives `now()`; by default the moment the formula is compiled. */
	now?: Date;
	/** Names the zone a moment's day is taken in: the display time zone. */
	timeZone?: string;
	/** Works out where parts of the formula in different units meet, and what to do with their values there (planUnits). */
	planUnits?: (node: Node) => {
		meetings: ReadonlyMap<Node, Meeting>;
		/** Gives what reads the texts a part takes from a list's items as their cells show them. */
		readers?: ReadonlyMap<Node, CellReader>;
		/** Holds the comparisons of a field that orders as it is written (UnitPlan). */
		asWritten?: ReadonlySet<Node>;
		/** Says how a part's number counts the hundredths of percentages written as text (UnitPlan). */
		percentsIn?: (node: Node) => Percents | undefined;
		/** Holds how amounts of different scales join, and the sums refused (MeaningPlan). */
		brings?: MeaningPlan['brings'];
		refused?: MeaningPlan['refused'];
		/** Says what a part gives, by the table's items: `duration` for a day less a day. */
		gives?: (node: Node) => string;
		unsure?: MeaningPlan['unsure'];
		plain?: MeaningPlan['plain'];
		perPiece?: MeaningPlan['perPiece'];
		/** Holds the parts that read an amount of money from each item of a list. */
		amounts?: ReadonlySet<Node>;
	};
	/** Told as a formula that reads the clock is compiled; `moment` when it reads `now()`, not `today()` alone. */
	onclock?: (moment: boolean) => void;
	/** Told as the formula runs and what it gives depends on the time zone: it takes a moment's day, or `today()`. */
	onzone?: () => void;
}

/** Reads a cell as a formula takes it: a text its cell shows as an amount as a Reading, anything else as it is. */
export type CellReader = (
	v: unknown,
	cells: Record<string, unknown>,
	/** Holds the table's item, where `cells` is a record nested in it: its currency is theirs. */
	row?: Record<string, unknown>
) => unknown;

/** Gives the clock formulas run on for a document's format: the one it fixes, else the reader's. */
export const formulaClock = ({
	timeZone,
	clock,
	onclock
}: {
	timeZone?: string;
	clock?: FixedClock;
	onclock?: CompileOptions['onclock'];
}): CompileOptions => ({
	timeZone,
	onclock,
	...(clock && { today: clock.today, now: new Date(clock.now) })
});

/** Holds what a closure reads: the item names are fields of, the table's item, its place. */
interface Env {
	item: unknown;
	row: Record<string, unknown>;
	index: number;
}

type Run = (env: Env) => unknown;

class Refused extends Error {
	readonly error: FormulaError;
	constructor(error: FormulaError) {
		super(error.code);
		this.error = error;
	}
}

/** Compiles a formula, or says why it can't run. */
export function compileFormula(
	text: string,
	options: CompileOptions = {}
): Formula | { error: FormulaError } {
	const { node, problems } = parseFormula(text);
	if (problems.length) {
		const p = problems[0];
		return {
			error: { code: 'syntax', start: p.start, end: p.end, problem: p }
		};
	}
	const now = options.now ?? new Date();
	const clock: Clock = {
		now: new Moment(now.getTime()),
		today:
			(options.today && asDay(options.today))
			|| dayIn(new Moment(now.getTime()), options.timeZone),
		timeZone: options.timeZone,
		onzone: options.onzone
	};
	const c = new Compiler(clock, text, options.planUnits?.(node));
	let run: Run;
	try {
		run = c.part(node, true);
	} catch (e) {
		if (e instanceof Refused) return { error: e.error };
		throw e;
	}
	const formula: Formula = {
		run: (cells, index = -1) => run({ item: cells, row: cells, index }),
		reads: [...c.reads],
		windows: c.windows
	};
	if (c.readsClock) options.onclock?.(c.readsNow);
	if (c.readsClock)
		formula.asOf = c.readsNow
			? { day: clock.today.iso, moment: now }
			: { day: clock.today.iso };
	return formula;
}

/** Tells whether a value is true or false, or empty; anything else can't be a condition. */
function condition(v: unknown): boolean | null {
	if (v === true || v === false) return v;
	if (isEmpty(v)) return null;
	throw new FormulaFault('not_a_condition', { found: kindOf(v) });
}

/** Reads a field of a record as data holds it; nothing for what every object inherits. */
function field(v: unknown, name: string): unknown {
	if (isPlainObject(v)) return own(v, name) ?? null;
	return null;
}

/** Reads a field of a nested record as its cells show it: `lines[].total`. */
function nestedField(
	v: unknown,
	name: string,
	row: Record<string, unknown>,
	read?: CellReader
): unknown {
	const x = field(v, name);
	return read ? read(x, v as Record<string, unknown>, row) : x;
}

/** Caps how much of a formula's part a message quotes. */
const PART_LENGTH = 40;

/** Tells whether a fault is about one value of the wrong kind and doesn't say yet which part gave it. */
const unnamed = (e: unknown): e is FormulaFault =>
	e instanceof FormulaFault
	&& (e.code === 'wrong_kinds' || e.code === 'not_a_list')
	&& !e.detail.right
	&& !e.detail.field;

/** Adds to a fault the part of the formula, as written, that gave the value it is about. */
const naming = (e: FormulaFault, field: string) =>
	new FormulaFault(e.code, { ...e.detail, field }, e.value);

class Compiler {
	readonly reads = new Set<string>();
	readonly windows: SinceWindow[] = [];
	readsClock = false;
	readsNow = false;
	readonly #clock: Clock;
	readonly #text: string;
	readonly #meetings: ReadonlyMap<Node, Meeting> | undefined;
	readonly #readers: ReadonlyMap<Node, CellReader> | undefined;
	/** Holds, for each part of a product, the whole product, and whether the part is above its line. */
	readonly #chains = new Map<Node, { chain: Chain; above: boolean }>();
	readonly #plan:
		| ReturnType<NonNullable<CompileOptions['planUnits']>>
		| undefined;

	constructor(
		clock: Clock,
		text: string,
		plan?: ReturnType<NonNullable<CompileOptions['planUnits']>>
	) {
		this.#clock = clock;
		this.#text = text;
		this.#meetings = plan?.meetings;
		this.#readers = plan?.readers;
		this.#plan = plan;
	}

	/** Gives what brings the values that meet at `node` to one unit, where their units differ. */
	#join(node: Node): Join | undefined {
		const meeting = this.#meetings?.get(node);
		if (!meeting) return undefined;
		if (!('clash' in meeting)) return meeting;
		const { clash } = meeting;
		return {
			fault: new FormulaFault('different_units', {
				left: clash.leftUnit,
				right: clash.rightUnit,
				leftField: this.#written(clash.left),
				rightField: this.#written(clash.right)
			})
		};
	}

	/** Gives a part of the formula as written, cut short, for a message to name it. */
	#written(node: Node): string {
		return shorten(
			oneLine(this.#text.slice(node.start, node.end)),
			PART_LENGTH
		);
	}

	/**
	 * Says which argument gave the value a fault from a call is about: the one it holds, else the only
	 * one; rethrows anything else as it is.
	 */
	#named(e: unknown, args: readonly Node[], values: readonly unknown[]): never {
		if (!unnamed(e)) throw e;
		let i = values.indexOf(e.value);
		if (i < 0 && args.length === 1) i = 0;
		throw i < 0 ? e : naming(e, this.#written(args[i]));
	}

	/** Compiles a part; `top` says names in it are the table's item's fields, not a list item's. */
	part(node: Node, top: boolean): Run {
		const run = this.#part(node, top);
		if (!this.#plan?.unsure?.has(node)) return run;
		return (env) => withoutCurrency(run(env));
	}

	#part(node: Node, top: boolean): Run {
		switch (node.type) {
			case 'number':
			case 'text':
			case 'boolean': {
				const v = node.value;
				return () => v;
			}
			case 'null':
			case 'missing':
				return () => null;
			case 'self':
				return (env) => env.item;
			case 'duration': {
				const d = new Duration(node.value * UNIT_MS[node.unit]);
				return () => d;
			}
			case 'list': {
				const items = node.items.map((n) => this.part(n, top));
				// A list of values written out is the same for every item: built once.
				if (node.items.every((n) => PLAIN.has(n.type))) {
					const fixed = items.map((f) => f({ item: null, row: {}, index: -1 }));
					return () => fixed;
				}
				return (env) => items.map((f) => f(env));
			}
			case 'name':
				return this.#name(node, top);
			case 'field':
				return this.#field(node, top);
			case 'index': {
				const object = this.part(node.object, top);
				const i = node.index;
				return (env) => {
					const list = this.#list(object(env), node.object);
					return list && (list.at(i) ?? null);
				};
			}
			case 'every': {
				const object = this.#many(node.object, top);
				return (env) => this.#items(object(env), node.object);
			}
			case 'where': {
				const object = this.#many(node.object, top);
				const test = this.part(node.condition, false);
				return (env) =>
					this.#items(object(env), node.object)?.filter(
						(item) => condition(test({ ...env, item })) === true
					) ?? null;
			}
			case 'each': {
				const object = this.#many(node.object, top);
				const body = this.part(node.body, false);
				return (env) =>
					this.#items(object(env), node.object)?.map((item) =>
						body({ ...env, item })
					) ?? null;
			}
			case 'call':
				return this.#call(node, top);
			case 'unary':
				return this.#unary(node, top);
			case 'binary':
				return this.#binary(node, top);
			case 'ternary': {
				const test = this.part(node.test, top);
				let then = this.part(node.then, top);
				let otherwise = this.part(node.otherwise, top);
				const join = this.#join(node);
				// A 0 fits a length: `end ? end - start : 0`.
				const zeroFor = (branch: Node, other: Node) =>
					writtenNumber(branch) === 0
					&& this.#plan?.gives?.(other) === 'duration';
				if (zeroFor(node.then, node.otherwise)) then = noLength;
				if (zeroFor(node.otherwise, node.then)) otherwise = noLength;
				const branches: Run[] = join
					? [
							(env) => joined(then(env), 0, join),
							(env) => joined(otherwise(env), 1, join)
						]
					: [then, otherwise];
				const bring = this.#bring(node);
				return (env) => {
					const i = condition(test(env)) === true ? 0 : 1;
					const v = branches[i](env);
					// A number that shows as a date takes after the other branch.
					if (v instanceof DateReading)
						return pickedFrom(v, [unlessFault(branches[1 - i], env)]);
					return bring ? bring(i ? [null, v] : [v], i, env) : v;
				};
			}
		}
	}

	/** Reads `v`, which the part `node` gave, as a list, or fails naming that part. */
	#list(v: unknown, node: Node): unknown[] | null {
		if (isEmpty(v)) return null;
		if (!Array.isArray(v))
			throw new FormulaFault(
				'not_a_list',
				{ found: kindOf(v), field: this.#written(node) },
				v
			);
		return v;
	}

	/** Reads what brackets go through: a list's items, or a record's values in the order written. */
	#items(v: unknown, node: Node): unknown[] | null {
		return isPlainObject(v) && !(v instanceof Reading)
			? Object.values(v)
			: this.#list(v, node);
	}

	/** Compiles a list a bracket follows; a list of lists from a path through a list flattens one level. */
	#many(node: Node, top: boolean): Run {
		const object = this.part(node, top);
		if (!marksMany(node)) return object;
		return (env) => {
			const v = object(env);
			return Array.isArray(v) && v.some(Array.isArray)
				? v.flatMap((x) => (Array.isArray(x) ? x : [x]))
				: v;
		};
	}

	#name(node: NodeOf<'name'>, top: boolean): Run {
		const name = node.name;
		if (name === 'row' && !node.quoted) return (env) => env.row;
		if (top) {
			this.reads.add(name);
			return (env) => field(env.row, name);
		}
		const read = this.#readers?.get(node);
		return (env) => nestedField(env.item, name, env.row, read);
	}

	#field(node: NodeOf<'field'>, top: boolean): Run {
		const object = this.part(node.object, top);
		const name = node.name;
		if (
			top
			&& node.object.type === 'name'
			&& node.object.name === 'row'
			&& !node.object.quoted
		)
			this.reads.add(name);
		const many = marksMany(node.object);
		const read = this.#readers?.get(node);
		return (env) => {
			const v = object(env);
			if (!Array.isArray(v)) return nestedField(v, name, env.row, read);
			if (!many) throw new FormulaFault('list_needs_brackets', { name });
			return v.map((x) => nestedField(x, name, env.row, read));
		};
	}

	#call(node: NodeOf<'call'>, top: boolean): Run {
		const f = formulaFunction(node.name);
		const at = { start: node.nameStart, end: node.nameEnd, name: node.name };
		if (!f) throw new Refused({ code: 'unknown_function', ...at });
		this.#arity(f, node.args.length, at);
		if (f.name === 'all') return this.#all(node, top, at);
		if (f.name === 'since') return this.#since(node, top, at);
		if (f.name === 'matches') this.#pattern(node.args[1]);
		if (f.name === 'today' || f.name === 'now') {
			this.readsClock = true;
			if (f.name === 'now') this.readsNow = true;
		}
		const args = node.args.map((n) => this.part(n, top));
		const library = LIBRARY[f.name];
		const clock = this.#clock;
		// A fault about a value names the argument that gave it; the arguments run outside, so a
		// fault of theirs keeps its own name.
		const join = this.#join(node);
		const ofList = node.args[0]?.type === 'list';
		const bring = this.#bring(node);
		const asWritten = this.#plan?.asWritten?.has(node);
		const refused = this.#refusedItems(node);
		const impl = (given: unknown[], env: Env) => {
			refused?.(given[0]);
			let values = given;
			if (join) {
				const all = (vs: unknown[]) => vs.map((v, i) => joined(v, i, join));
				values = ofList ? [all(given[0] as unknown[])] : all(given);
			}
			if (bring) {
				const all = (vs: unknown[]) => vs.map((_, i) => bring(vs, i, env));
				values =
					ofList && node.args.length === 1
						? [all(values[0] as unknown[])]
						: all(values);
			}
			try {
				return library(values, clock, asWritten);
			} catch (e) {
				if (ofList) this.#unlikeItems(e, node, values[0]);
				return this.#named(e, node.args, values);
			}
		};
		// A function made for one value, after a list marked with [ ], reads each item.
		if (!takesList(f) && node.args[0] && marksMany(node.args[0]))
			return (env) => {
				const [first, ...rest] = args.map((a) => a(env));
				if (!Array.isArray(first)) return impl([first, ...rest], env);
				return first.map((x) => impl([x, ...rest], env));
			};
		// The sum of no amount (`lines[qty > 1].total` keeping no line) is zero in the item's currency: the column stays money.
		if (f.name === 'sum' && this.#plan?.amounts?.has(node.args[0]))
			return (env) => {
				const list = args[0](env);
				const currency =
					Array.isArray(list) && list.every(isEmpty) && rowCurrency(env.row);
				return currency ? new Money(0, currency) : impl([list], env);
			};
		return (env) =>
			impl(
				args.map((a) => a(env)),
				env
			);
	}

	/** Refuses `sum([total_cents, qty])` as `total_cents + qty` is, where no currency tells the two apart. */
	#refusedItems(node: NodeOf<'call'>) {
		const kinds = this.#plan?.refused?.get(node);
		const list = node.args[0];
		if (!kinds || list?.type !== 'list') return undefined;
		const [i, j] = [kinds.indexOf('money'), kinds.lastIndexOf('number')];
		const [left, right] = [i, j].map((k) => this.#written(list.items[k]));
		const help = this.#besideMoney(node, list.items[j]);
		return (values: unknown) => {
			const [a, b] = [i, j].map((k) => (values as unknown[])[k]);
			if (isEmpty(a) || isEmpty(b)) return;
			throw wrongKinds(
				{
					op: node.name,
					left: 'money',
					right: 'number',
					leftField: left,
					rightField: right,
					...help
				},
				a,
				b
			);
		};
	}

	/** Names the money and the number among the items of a list written out that a function can't take together. */
	#unlikeItems(e: unknown, node: NodeOf<'call'>, values: unknown) {
		const [list] = node.args;
		if (!unnamed(e) || list.type !== 'list' || !Array.isArray(values)) return;
		const i = values.findIndex((v) => asMoney(v));
		const j = values.findIndex((v) => typeof typed(v) === 'number');
		if (i < 0 || j < 0) return;
		throw wrongKinds(
			{
				op: node.name,
				left: 'money',
				right: 'number',
				leftField: this.#written(list.items[i]),
				rightField: this.#written(list.items[j]),
				...this.#besideMoney(node, list.items[j])
			},
			values[i],
			values[j]
		);
	}

	/** Builds what brings a value to the scale of those it meets at `node`, by its place among them (MeaningPlan). */
	#bring(node: Node) {
		const brings = this.#plan?.brings?.get(node);
		if (!brings) return undefined;
		const each = brings.map(({ scale, like, money, beside }) => {
			const words = like && keyWords(like.name);
			const one = (v: unknown, env: Env, all: readonly unknown[]): unknown => {
				if (Array.isArray(v)) return v.map((x) => one(x, env, all));
				if (typeof v === 'string' || isEmpty(v)) return v;
				const amount = asMoney(v);
				if (scale && amount)
					return new Money(
						certain(amount.amount * scale(amount.currency)),
						amount.currency
					);
				if (amount || money) return v;
				const n = countOf(v);
				if (n === undefined) return v;
				if (scale) return certain(n * scale(undefined));
				if (beside) {
					const other = all.map(asMoney).find(Boolean);
					return other ? new Money(n, other.currency) : v;
				}
				const currency =
					words
					&& (like?.options?.currency?.toUpperCase()
						?? currencyFor(words, env.item)
						?? rowCurrency(env.row));
				return currency ? new Money(n, currency) : v;
			};
			return one;
		});
		return (all: readonly unknown[], i: number, env: Env) =>
			each[i](all[i], env, all);
	}

	#arity(f: FormulaFunction, given: number, at: Omit<FormulaError, 'code'>) {
		const least = (f.takes.length ? 1 : 0) + f.more.length - (f.optional ?? 0);
		const most = f.variadic
			? Infinity
			: (f.takes.length ? 1 : 0) + f.more.length;
		if (given < least || given > most)
			throw new Refused({ code: 'arity', ...at });
	}

	/** Compiles `all(list[condition])`: whether the condition kept every item of the list. */
	#all(
		node: NodeOf<'call'>,
		top: boolean,
		at: Omit<FormulaError, 'code'>
	): Run {
		const arg = node.args[0];
		if (arg.type !== 'where')
			throw new Refused({ code: 'all_needs_condition', ...at });
		const object = this.#many(arg.object, top);
		const test = this.part(arg.condition, false);
		return (env) => {
			const list = this.#list(object(env), arg.object);
			return (
				list && list.every((item) => condition(test({ ...env, item })) === true)
			);
		};
	}

	/** Compiles `since(at)`: read by item from what the run worked out over the table in time order. */
	#since(
		node: NodeOf<'call'>,
		top: boolean,
		at: Omit<FormulaError, 'code'>
	): Run {
		if (!top) throw new Refused({ code: 'since_inside', ...at });
		const moment = this.part(node.args[0], true);
		const window: SinceWindow = {
			at: (cells) => moment({ item: cells, row: cells, index: -1 })
		};
		this.windows.push(window);
		return (env) => window.byIndex?.[env.index] ?? null;
	}

	/** Refuses a pattern that isn't written in the formula, or that could backtrack for ever. */
	#pattern(arg: Node | undefined) {
		if (!arg) return;
		if (arg.type !== 'text')
			throw new Refused({
				code: 'pattern_not_written',
				start: arg.start,
				end: arg.end
			});
		if (riskyPattern(arg.value))
			throw new Refused({
				code: 'unsafe_pattern',
				start: arg.start,
				end: arg.end
			});
		try {
			new RegExp(arg.value, 'u');
		} catch {
			throw new Refused({
				code: 'unsafe_pattern',
				start: arg.start,
				end: arg.end
			});
		}
	}

	#unary(node: NodeOf<'unary'>, top: boolean): Run {
		const operand = this.part(node.operand, top);
		if (node.op === '!')
			return (env) => {
				const v = condition(operand(env));
				return v === null ? null : !v;
			};
		const field = this.#written(node.operand);
		return (env) => {
			const v = operand(env);
			try {
				return negate(v);
			} catch (e) {
				throw unnamed(e) ? naming(e, field) : e;
			}
		};
	}

	/** Names both sides, as written, in a fault about the kinds an operator was given. */
	#sides(node: NodeOf<'binary'>) {
		const { left, right, op } = node;
		const sides = {
			leftField: this.#written(left),
			rightField: this.#written(right)
		};
		return (e: unknown) => {
			if (
				!(e instanceof FormulaFault)
				|| e.code !== 'wrong_kinds'
				|| !e.detail.right
				|| e.detail.leftField
			)
				return e;
			const help =
				(op === '+' || op === '-')
				&& this.#besideMoney(node, e.detail.left === 'number' ? left : right);
			return new FormulaFault(
				e.code,
				{ ...e.detail, ...sides, ...help },
				e.value
			);
		};
	}

	/**
	 * Says what helps where `number`, a part of the sum `node`, stands beside money: the plain columns it reads, which
	 * may be amounts (`columns`), and how to write a price per piece (`write`).
	 */
	#besideMoney(node: Node, number: Node): Record<string, string> {
		const names = new Set<string>();
		const look = (n: Node) => {
			if (this.#plan?.plain?.has(n)) names.add(this.#nameOf(n));
			else childrenOf(n).forEach(look);
		};
		look(number);
		const [column, ...more] = names;
		// An average of the two counts them: it isn't their sum.
		const write =
			node.type === 'call' && node.name !== 'sum'
				? undefined
				: this.#perPiece(node);
		return {
			...(column && (more.length ? { columns: 'several' } : { column })),
			...(write && { write })
		};
	}

	/** Gives the name the options know a field by: `fee` for `lines[].fee`. */
	#nameOf(node: Node): string {
		return node.type === 'field' || node.type === 'name'
			? node.name
			: oneLine(this.#text.slice(node.start, node.end));
	}

	/** Writes `total_cents + 30 * qty` as `(total_cents / qty + 30) * qty`, where the plan knows it gives the same. */
	#perPiece(node: Node): string | undefined {
		const parts = this.#plan?.perPiece?.get(node);
		if (!parts) return undefined;
		const code = (n: Node) => {
			const text = oneLine(this.#text.slice(n.start, n.end));
			return n.type === 'binary' || n.type === 'ternary' ? `(${text})` : text;
		};
		const { amount, count, rate } = parts;
		const by = count.map(code).join(' * ');
		const each = `${code(amount)} / ${count.length > 1 ? `(${by})` : by}`;
		const price = rate.map(code).join(' * ');
		const minus = node.type === 'binary' && node.op === '-';
		const first = amount.start < rate[0].start;
		const both = first ? [each, price] : [price, each];
		return `(${both.join(minus ? ' - ' : ' + ')}) * ${by}`;
	}

	/** Notes the product each of its parts belongs to, before they compile. */
	#noteChain(node: NodeOf<'binary'>) {
		if (this.#chains.has(node)) return;
		const chain = chainOf(node, (n) => this.#plan?.percentsIn?.(n));
		const note = (n: Node, above: boolean) => {
			if (n.type !== 'binary' || (n.op !== '*' && n.op !== '/')) return;
			this.#chains.set(n, { chain, above });
			note(n.left, above);
			note(n.right, n.op === '*' ? above : !above);
		};
		note(node, true);
	}

	/**
	 * Refuses a product with a percentage written as text, or a quotient by one: `20%` counts 20 here, and the
	 * product would be a hundred times too much. Not where the product is divided by 100 somewhere
	 * (`price * (100 - tax) / 100`), a written number scales the percentage (`tax * 2`), or two percentages have
	 * a ratio. The fault says what to write where that gives the right figure.
	 */
	#timesPercent(node: NodeOf<'binary'>) {
		const { op, left, right } = node;
		const literal = [left, right].map((n) => writtenNumber(n) !== undefined);
		if (literal[1] || (op === '*' && literal[0])) return undefined;
		const { chain, above } = this.#chains.get(node)!;
		const { net, up, down } = chain;
		if (
			chain.percents.length
			&& (net === 0 || (net > 0 ? down >= net : up >= -net))
		)
			return undefined;
		const parts = [left, right].map((n) => this.#plan?.percentsIn?.(n));
		const cells = parts.map(
			(p) => p?.some && p.fields.map((n) => this.part(n, false))
		);
		const isPercent = (v: unknown, i: number, env: Env) =>
			cells[i]
				? cells[i].some((cell) => isPercentText(cell(env)))
				: !!parts[i] || isPercentText(v);
		const code = (n: Node) => oneLine(this.#text.slice(n.start, n.end));
		const inBrackets = (n: Node) =>
			n.type === 'binary' || n.type === 'ternary' ? `(${code(n)})` : code(n);
		const share = (n: Node, percents: Percents | undefined) => {
			if (percents?.form !== 'parts') return `(${inBrackets(n)} / 100)`;
			// `1 + tax`: only the percentage in it is divided.
			return `(${percents.fields
				.toReversed()
				.reduce(
					(text, { end }) =>
						`${text.slice(0, end - n.start)} / 100${text.slice(end - n.start)}`,
					code(n)
				)})`;
		};
		const refuse = (i: 0 | 1) => {
			const field = this.#written([left, right][i]);
			// Another percentage, or a written hundred, in the product: dividing this one alone may not be right.
			if (parts[i]?.form === 'unsure' || Math.abs(net) > 1 || up || down)
				return new FormulaFault('times_percent', { field });
			const sides = [left, right].map((n, k) =>
				k === i ? share(n, parts[i]) : inBrackets(n)
			);
			return new FormulaFault('times_percent', {
				field,
				write: `${sides[0]} ${op} ${sides[1]}`
			});
		};
		// A percentage only a cell tells, in a column of other numbers: divided by 100 in the product, it is one.
		const paid = (over: boolean) =>
			!chain.percents.length && (over ? down : up) > 0;
		return (a: unknown, b: unknown, env: Env): FormulaFault | undefined => {
			if (isEmpty(a) || isEmpty(b)) return undefined;
			const [p, q] = [isPercent(a, 0, env), isPercent(b, 1, env)];
			if (op === '/') return q && !p && !paid(!above) ? refuse(1) : undefined;
			if (paid(above)) return undefined;
			if (q) return refuse(1);
			return p ? refuse(0) : undefined;
		};
	}

	#binary(node: NodeOf<'binary'>, top: boolean): Run {
		if (node.op === '*' || node.op === '/') this.#noteChain(node);
		let left = this.part(node.left, top);
		let right = this.part(node.right, top);
		const op = node.op;
		const join = op === 'in' ? undefined : this.#join(node);
		if (join) {
			// Both sides are worked out as the first is asked for, so they can be held against each other.
			const [first, second] = [left, right];
			let b: unknown;
			left = (env) => {
				const pair = joinedPair(first(env), second(env), join, op);
				b = pair[1];
				return pair[0];
			};
			right = () => b;
		}
		const bring = op === 'in' ? undefined : this.#bring(node);
		if (bring) {
			const [first, second] = [left, right];
			let b: unknown;
			left = (env) => {
				const pair = [first(env), second(env)];
				b = bring(pair, 1, env);
				return bring(pair, 0, env);
			};
			right = () => b;
		}
		switch (op) {
			case '&&':
				return (env) => {
					const lv = left(env);
					if (lv === false) return false;
					const l = lv === true ? true : condition(lv);
					if (l === false) return false;
					const rv = right(env);
					if (rv === false) return false;
					const r = rv === true ? true : condition(rv);
					if (r === false) return false;
					return l === null || r === null ? null : true;
				};
			case '||':
				return (env) => {
					const lv = left(env);
					if (lv === true) return true;
					const l = lv === false ? false : condition(lv);
					if (l === true) return true;
					const rv = right(env);
					if (rv === true) return true;
					const r = rv === false ? false : condition(rv);
					if (r === true) return true;
					return l === null || r === null ? null : false;
				};
			case '==':
				return (env) => same(left(env), right(env));
			case '!=':
				return (env) => !same(left(env), right(env));
			case 'in': {
				const each =
					node.right.type === 'list'
						? node.right.items.map((item) => this.#join(item))
						: undefined;
				const all = this.#join(node);
				const brings =
					node.right.type === 'list'
						? node.right.items.map((item) => this.#bring(item))
						: undefined;
				return (env) => {
					const list = this.#list(right(env), node.right);
					if (!list) return null;
					const v = left(env);
					return list.some((x, i) => {
						const join = each ? each[i] : all;
						const bring = brings?.[i];
						const [a, b] = bring
							? [bring([v, x], 0, env), bring([v, x], 1, env)]
							: [v, x];
						return join ? same(...joinedPair(a, b, join, op)) : same(a, b);
					});
				};
			}
			case '<':
			case '<=':
			case '>':
			case '>=': {
				const order = ORDER[op];
				const asWritten = this.#plan?.asWritten?.has(node);
				const sides = this.#sides(node);
				return (env) => {
					const a = left(env);
					const b = right(env);
					// Two numbers, the common case, compare on the spot.
					if (typeof a === 'number' && typeof b === 'number')
						return order(a - b);
					if (isEmpty(a) || isEmpty(b)) return null;
					try {
						return order(compare(a, b, op, asWritten));
					} catch (e) {
						throw sides(e);
					}
				};
			}
			default: {
				const sides = this.#sides(node);
				const refusal =
					op === '*' || op === '/' ? this.#timesPercent(node) : undefined;
				const kinds = this.#plan?.refused?.get(node);
				const times = kinds?.every((k) => k === 'number');
				// `(end - start) / 60` over Unix seconds is minutes, by hand.
				const factor = writtenNumber(node.right);
				const step =
					(op === '*' || op === '/')
					&& factor !== undefined
					&& isTimeStep(factor);
				return (env) => {
					const a = left(env);
					const b = right(env);
					const fault = refusal?.(a, b, env);
					if (fault) throw fault;
					// Two numbers that show as dates are no bare numbers, and among times a bare number is none.
					const bare = (v: unknown) =>
						!(v instanceof DateReading) && countOf(v) !== undefined;
					if (
						kinds
						&& (times ? bare(a) || bare(b) : bare(a) && bare(b))
						&& !isEmpty(a)
						&& !isEmpty(b)
					)
						throw sides(
							wrongKinds({ op, left: kinds[0], right: kinds[1] }, a, b)
						);
					try {
						return step && a instanceof Duration && a.per && a.per < DAY_MS
							? arithmetic(op, a.ms / a.per, b)
							: arithmetic(op, a, b);
					} catch (e) {
						throw sides(e);
					}
				};
			}
		}
	}
}

/** Holds how values that meet are brought to one unit, or the fault of those that can't be. */
type Join =
	| { fault: FormulaFault }
	| { fault?: undefined; brings: readonly Bring[]; spans: boolean };

/**
 * Brings one of several values to pick from or add up to the unit they meet in: a span of time where
 * one of them is. Fails for a number no factor converts.
 */
function joined(v: unknown, i: number, join: Join): unknown {
	const n = countOf(v);
	if (n === undefined) return v;
	if (join.fault) throw join.fault;
	const { count, ms } = join.brings[i];
	const span = join.spans ? ms?.(n) : undefined;
	if (span !== undefined) return new Duration(span);
	return count ? count(n) : v;
}

/**
 * Brings an operator's two values to one unit: numbers by their factor, a number that counts time to a
 * span beside a span, or beside the date it is added to or taken from.
 */
function joinedPair(
	a: unknown,
	b: unknown,
	join: Join,
	op: BinaryOp
): [unknown, unknown] {
	const x = countOf(a);
	const y = countOf(b);
	if (x !== undefined && y !== undefined) {
		if (join.fault) throw join.fault;
		const [left, right] = join.brings;
		return [left.count ? left.count(x) : a, right.count ? right.count(y) : b];
	}
	if (join.fault) return [a, b];
	const spanOf = (n: number, i: number) => {
		const v = i ? b : a;
		// Beside a date or a length it is the date it shows as, and a number of no unit stays what its cell is.
		const ms = v instanceof DateReading ? undefined : join.brings[i].ms?.(n);
		return ms === undefined ? v : new Duration(ms);
	};
	if (x !== undefined && (isSpan(b) || (op === '+' && isDate(b))))
		return [spanOf(x, 0), b];
	if (
		y !== undefined
		&& (isSpan(a) || ((op === '+' || op === '-') && isDate(a)))
	)
		return [a, spanOf(y, 1)];
	return [a, b];
}

/** Works a part out that isn't asked for, only to see what it is: nothing where it fails. */
function unlessFault(run: Run, env: Env): unknown {
	try {
		return run(env);
	} catch (e) {
		if (e instanceof FormulaFault) return undefined;
		throw e;
	}
}

const isSpan = (v: unknown) =>
	v instanceof Duration
	|| (v instanceof Reading && v.value instanceof Duration);

const isDate = (v: unknown) => asDate(v) !== undefined;

/** Lists the parts that are a value written out, the same for every item. */
const PLAIN = new Set<Node['type']>([
	'number',
	'text',
	'boolean',
	'null',
	'duration'
]);

const ORDER = {
	'<': (n: number) => n < 0,
	'<=': (n: number) => n <= 0,
	'>': (n: number) => n > 0,
	'>=': (n: number) => n >= 0
};

function negate(v: unknown): unknown {
	if (isEmpty(v)) return null;
	const t = typed(v);
	if (typeof t === 'number') return -t;
	if (t instanceof Duration) return new Duration(-t.ms);
	if (t instanceof Money) return new Money(-t.amount, t.currency, t.places);
	throw wrongKinds({ op: '-', needs: 'number', left: kindOf(v) }, v);
}

/** Works out `+ - * / %` on two values, by what they hold: numbers, money, dates and durations, text joined. */
function arithmetic(op: BinaryOp, a: unknown, b: unknown): unknown {
	if (op === '+' || op === '-') [a, b] = besideLength([a, b]);
	if (
		op === '-'
		&& a instanceof DateReading
		&& b instanceof DateReading
		&& a.per
		&& b.per
	) {
		const per = a.per === b.per ? a.per : undefined;
		return new Duration(msOf(a.date) - msOf(b.date), false, per);
	}
	const texts = op === '+' ? joinedText(a, b) : undefined;
	if (texts !== undefined) return texts;
	if (isEmpty(a) || isEmpty(b)) return null;
	if (op === '+' && (typeof a === 'string') !== (typeof b === 'string')) {
		const text = typeof a === 'string' ? a : (b as string);
		if (
			asNumber(text) === undefined
			&& typed(text) === text
			&& !readsTwoWays(text)
		)
			throw new FormulaFault('join_text', {
				found: kindOf(typeof a === 'string' ? b : a)
			});
	}
	const [x, y] =
		(op === '-' ? datesApart(a, b) : undefined)
		?? (op === '+' || op === '-' ? moved(a, b) : asPair(a, b));
	if (typeof x === 'number' && typeof y === 'number') return numbers(op, x, y);
	const result = withUnits(op, x, y);
	if (result !== undefined) return result;
	throw wrongKinds({ op, left: kindOf(a), right: kindOf(b) }, a, b);
}

/** Reads two values to add or take away: a cell that shows a date is that date beside a length of time. */
function moved(a: unknown, b: unknown): [unknown, unknown] {
	if (a instanceof DateReading && isSpan(b)) return [a.date, typed(b)];
	if (b instanceof DateReading && isSpan(a)) return [typed(a), b.date];
	return asPair(a, b);
}

/**
 * Joins two values with `+` where their type is text, whatever digits they hold; undefined where they add. A
 * cell that shows an amount adds to another and to digits, and joins with any other text as it is written.
 * Text that reads two ways (`6,420`) beside a number of any kind does neither.
 */
function joinedText(a: unknown, b: unknown): string | undefined {
	const s = textIn(a);
	const t = textIn(b);
	if (s === undefined || t === undefined || meetTwoWays(a, b)) return undefined;
	// A length added to a day or a moment moves it.
	if ((isSpan(a) && isDate(b)) || (isSpan(b) && isDate(a))) return undefined;
	const adds = (v: unknown) => v instanceof Reading && v.adds;
	if (adds(a) && adds(b)) return undefined;
	const beside = adds(a) ? b : a;
	return (adds(a) || adds(b)) && asNumber(beside) !== undefined
		? undefined
		: s + t;
}

const msOf = (date: Day | Moment) =>
	date instanceof Day ? date.n * DAY_MS : date.ms;
/** Gives the number of an amount that may be whole or not, and those of a list of them. */
const withoutCurrency = (v: unknown): unknown => {
	if (Array.isArray(v)) return v.map(withoutCurrency);
	return v instanceof Money ? v.amount : v;
};
const noLength: Run = () => new Duration(0);

function numbers(op: BinaryOp, x: number, y: number): number {
	switch (op) {
		case '+':
			return x + y;
		case '-':
			return x - y;
		case '*':
			return x * y;
		default:
			if (y === 0) throw new FormulaFault('divide_by_zero');
			return op === '/' ? x / y : x % y;
	}
}

/** Works out arithmetic on money, days, moments and durations; undefined where the kinds don't mix. */
function withUnits(op: BinaryOp, x: unknown, y: unknown): unknown {
	if (x instanceof Money || y instanceof Money) return money(op, x, y);
	if ([x, y].some((v) => v instanceof Duration && v.calendar))
		throw new FormulaFault('calendar_length');
	if (op === '-' && x instanceof Day && y instanceof Day)
		return new Duration((x.n - y.n) * DAY_MS, false, DAY_MS);
	if (op === '-' && x instanceof Moment && y instanceof Moment)
		return new Duration(x.ms - y.ms);
	if (
		(x instanceof Day && y instanceof Moment)
		|| (x instanceof Moment && y instanceof Day)
	)
		throw new FormulaFault('moment_and_day');
	if ((op === '+' || op === '-') && y instanceof Duration) {
		const ms = op === '+' ? y.ms : -y.ms;
		if (x instanceof Moment) return x.plus(ms);
		if (x instanceof Duration)
			return new Duration(x.ms + ms, false, x.per ?? y.per);
		if (x instanceof Day) {
			if (ms % DAY_MS) throw new FormulaFault('not_whole_days');
			return new Day(x.n + ms / DAY_MS);
		}
	}
	if (
		op === '+'
		&& x instanceof Duration
		&& (y instanceof Day || y instanceof Moment)
	)
		return withUnits('+', y, x);
	if (
		x instanceof Duration
		&& typeof y === 'number'
		&& (op === '*' || op === '/')
	)
		return new Duration(numbers(op, x.ms, y), false, x.per);
	if (op === '*' && typeof x === 'number' && y instanceof Duration)
		return new Duration(x * y.ms, false, y.per);
	// Rows per second, where the file counts in seconds.
	if (op === '/' && typeof x === 'number' && y instanceof Duration && y.per)
		return numbers('/', x, y.ms / y.per);
	if (op === '/' && x instanceof Duration && y instanceof Duration)
		return numbers('/', x.ms, y.ms);
	return undefined;
}

function money(op: BinaryOp, x: unknown, y: unknown): unknown {
	if (x instanceof Money && y instanceof Money) {
		sameCurrency(x, y);
		if (op === '+' || op === '-') {
			const sum = exactSum([x.amount, op === '+' ? y.amount : -y.amount]);
			return workedOut(Number(sum), x.currency, x, y);
		}
		if (op === '/') return numbers('/', x.amount, y.amount);
		return undefined;
	}
	if (x instanceof Money && typeof y === 'number' && op !== '+' && op !== '-')
		return workedOut(numbers(op, x.amount, y), x.currency, x);
	if (y instanceof Money && typeof x === 'number' && op === '*')
		return workedOut(x * y.amount, y.currency, y);
	return undefined;
}
