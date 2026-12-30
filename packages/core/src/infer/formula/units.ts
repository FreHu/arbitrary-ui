// Works out what a formula's numbers count in, before any item runs: each column's unit, as its
// options or its name state it (column-unit.ts), carried through the parts of the formula. Where two
// parts meet in different units (a sum, a comparison, the arms of `? :`), the compiler takes from here
// what to do with their values. Where nothing states a unit, numbers are taken as written.
import { isMeasure, statedUnitId } from '../values/measures';
import { FORMAT_UNITS, type FieldOptions } from '../aui-options';
import { EACH, isOneOf } from '../guards';
import { keyWords } from '../keys';
import { namesBytes, statedBitrate } from '../values/bytes-and-rates';
import { columnUnit } from '../values/column-unit';
import { namesMoment } from '../values/dates';
import { SPAN_ANY, statedTimeUnit } from '../values/durations';
import { multiplierOf } from '../values/multiplier';
import {
	meetingUnit,
	unitConverter,
	unitKind,
	unitRatio,
	unitSteps,
	type Converter,
	type UnitKind,
	isStep
} from '../values/unit-table';
import type { CellReader } from './compile';
import type { Meaning } from './meaning';
import {
	fieldsIn,
	conditionsAlong,
	overList,
	pathOf,
	sources,
	writtenNumber,
	chainOf,
	hundredsIn,
	hundredsUnder,
	type Percents
} from './paths';
import { childrenOf, type Node, type NodeOf } from './syntax';

/** Holds what a walk over a formula asks about its inputs. */
export interface FormulaInputs {
	/** Gives the options of a column, or of a field below it (`lines`, EACH, `total`). */
	options(column: string, ...below: string[]): FieldOptions | undefined;
	/** Says what a column holds, as formulas read it. */
	kind(column: string): string;
	/**
	 * Says what a column's numbers count in where its values tell: a computed column's formula, or a text that
	 * states it (`PT45M`, `9%`); undefined for any other column.
	 */
	unit(column: string): Counted | undefined;
	/**
	 * Says how a field's numbers count the hundredths of percentages written as text, 20 for `20%`: `unsure`
	 * where a formula added something else to them. Undefined for any other field.
	 */
	percentText(
		column: string,
		...below: string[]
	): Pick<Percents, 'form' | 'some'> | undefined;
	/** Tells whether a field orders as it is written: versions, and text an option forces. */
	asWritten(column: string, ...below: string[]): boolean;
	/** Names the unit a formula's column may count in, which its product dropped. */
	dropped(column: string): string | undefined;
	/** Says what a field's numbers stand for, and whether they are amounts (meaning.ts). */
	meaning(column: string, ...below: string[]): Meaning;
	/** Gives what reads a field's texts as its cells show them; undefined for a column a formula gave. */
	reader(column: string, ...below: string[]): CellReader | undefined;
	/** Says what a part of the formula gives, by the table's items: `duration` for a day less a day. */
	gives(node: Node): string;
}

/** Lists the functions that give one of their values, or their values added up: the unit stays. */
export const PICKS = [
	...['abs', 'sum', 'avg', 'min', 'max'],
	...['first', 'last', 'firstOf']
];
export const ROUNDS = ['round', 'floor', 'ceil'];
/** Lists the functions that take several values, not one and what to do with it. */
export const VARIADIC = new Set(['min', 'max', 'firstOf']);
const KEEPS_UNIT = new Set([...PICKS, ...ROUNDS]);

/** Lists the steps between sizes and rates: thousands as their units are named, 1024 as data often counts them. */
const SIZE_STEPS = [1, 2, 3, 4, 5].flatMap((k) => [1000 ** k, 1024 ** k]);

/** Holds, by kind, the numbers that may turn one unit into another when written in a formula. */
const STEPS: Record<UnitKind, readonly number[]> = {
	time: unitSteps('time'),
	percent: unitSteps('percent'),
	bitrate: SIZE_STEPS,
	bytes: SIZE_STEPS,
	mass: unitSteps('mass'),
	length: unitSteps('length'),
	area: unitSteps('area'),
	volume: unitSteps('volume'),
	speed: unitSteps('speed'),
	frequency: unitSteps('frequency'),
	temperature: []
};

/** Names what a column's numbers measure, its unit known or not; undefined where nothing says. */
function measures(
	name: string,
	options: FieldOptions | undefined
): UnitKind | undefined {
	const stated =
		options?.sourceUnit && unitKind(statedUnitId(options.sourceUnit));
	const format = options?.format;
	const words = keyWords(name);
	if (stated === 'time' || format === 'duration' || statedTimeUnit(words))
		return 'time';
	if (stated === 'percent' || format === 'percent') return 'percent';
	if (stated) return stated;
	if (format === 'bytes' || namesBytes(words)) return 'bytes';
	return statedBitrate(words) && 'bitrate';
}

/** Says which of a column's numbers are moments, by its options or its name. */
function momentsIn(
	name: string,
	options: FieldOptions | undefined
): Counted['dated'] {
	if (isMeasure(options?.sourceUnit)) return undefined;
	if (options?.format === 'date' || options?.dateFormat) return 'all';
	const words = keyWords(name);
	return namesMoment(words) && !words.some((w) => SPAN_ANY.has(w))
		? 'recent'
		: undefined;
}

const nameOf = (path: readonly string[]) => path.findLast((s) => s !== EACH)!;

/** Gives a field's options and the steps between the units it may count in, as the inputs know them. */
function field(inputs: FormulaInputs, [column, ...below]: string[]) {
	const options = inputs.options(column, ...below);
	const kind = measures(nameOf([column, ...below]), options);
	return { options, steps: kind && STEPS[kind] };
}

/** Tells whether a part reads a column that says what unit it counts in. */
export const readsUnit = (
	node: Node,
	scope: readonly string[],
	inputs: FormulaInputs
) =>
	fieldsIn(node, scope).some((path) => {
		const { options, steps } = field(inputs, path);
		return !!steps || options?.sourceUnit !== undefined;
	});

/**
 * Tells whether times or divided by `n` may turn what `node` reads into another unit: `n` is a step
 * between two units of its kind.
 */
export const converts = (
	n: number,
	node: Node,
	scope: readonly string[],
	inputs: FormulaInputs
) =>
	fieldsIn(node, scope).some((path) => {
		const { options, steps } = field(inputs, path);
		const named = columnUnit(nameOf(path), options)?.unit;
		const kind = named === undefined ? undefined : unitKind(named);
		return (steps ?? (kind && STEPS[kind]))?.some((step) => isStep(n, step));
	});

/** Describes what the numbers of a formula's part count in. */
export interface Counted {
	unit: string;
	/**
	 * Says the numbers count in `unit` for certain. False past `*` or `/` by a column, which may hold
	 * the ratio of two units (`wait / msPerSecond`): nothing is refused by it.
	 */
	sure: boolean;
	/** Says only the numbers from cells that state the unit count in it (`8%` beside 1200): the others have none. */
	some?: true;
	/** Says only a column's name states the unit. */
	named?: true;
	/** Says the values are spans of time, which hold their milliseconds. */
	span?: true;
	/** Says the numbers are moments, so none reads as a span: all of them, or those that fall in recent decades. */
	dated?: 'all' | 'recent';
	/** Says a `multiplier` scales what the cells show: it converts into no other unit. */
	scaled?: true;
	/** Holds what the written numbers around it have multiplied it by, so `/ 100 / 10` counts as `/ 1000`. */
	by?: number;
}

/** Finds what a column of the data states its numbers count in. */
export function statedUnit(
	name: string,
	options: FieldOptions | undefined
): Counted | undefined {
	const stated = columnUnit(name, options);
	return (
		stated && {
			...stated,
			sure: true,
			...(multiplierOf(options) !== undefined && { scaled: true as const })
		}
	);
}

/** Says what a part brings: its unit; `nothing`, for a zero, a text or `null`; undefined for a number of no known unit. */
type CountedPart = Counted | 'nothing' | undefined;

/** Names two parts whose units don't go together, for the message. */
export interface Clash {
	left: Node;
	leftUnit: string;
	right: Node;
	rightUnit: string;
}

/** Says how a part's numbers join the others'. */
export interface Bring {
	/** Turns a number into the unit the parts meet in; absent where it counts in it already. */
	count?: Converter;
	/** Gives a number's milliseconds, to meet a span of time; undefined for one that is a moment. */
	ms?: (n: number) => number | undefined;
}

/** Says what to do with the values of parts that meet in different units: fail, or bring them to one. */
export type Meeting =
	| { clash: Clash }
	| {
			/** Holds how each part's numbers join, in the parts' order. */
			brings: readonly Bring[];
			/** Says a part gives a span of time, so every part gives one. */
			spans: boolean;
	  };

/** Says a part may count in a unit that a formula took no notice of. */
export interface LostUnit {
	part: Node;
	unit: string;
}

/** Holds what a formula's units come to. */
export interface UnitPlan {
	/** Holds what to do where units meet, by the operator, call or list item where they do. */
	meetings: ReadonlyMap<Node, Meeting>;
	/** Says what the formula's own numbers count in; undefined where that isn't known. */
	result?: Counted;
	/** Holds the comparisons, and the calls of `min` and `max`, of a field that orders as it is written. */
	asWritten: ReadonlySet<Node>;
	/** Says how a part's number counts the hundredths of percentages written as text; undefined where it doesn't. */
	percentsIn: (node: Node) => Percents | undefined;
	/** Says how the formula's own number does. */
	percents?: Percents;
	/** Holds where each part that names a field of a list's items reads it: `steps`, EACH, `took`. */
	fields: ReadonlyMap<Node, readonly string[]>;
	/** Names the part whose unit its name states and a product dropped, where it meets another unit: `durationMs * 2 > wait`. */
	lost?: LostUnit;
	/** Names the unit a product dropped from the result, for a formula that reads it. */
	dropped?: string;
	/** Says a span of time was divided by a column with a unit: a plain number, though the run takes that column for a bare one. */
	quotient: boolean;
}

const DATES: ReadonlySet<string> = new Set(['day', 'moment']);

const SPAN: Counted = { unit: 'ms', sure: true, span: true };

/** Holds the window a number of milliseconds is read as a moment in, as the cells read it (dates.ts). */
const RECENT = { from: 1e11, to: 4e12 };

/** Gives how a part's numbers read as milliseconds; undefined for one that counts no time, or moments. */
function msOf({ unit, dated, scaled }: Counted): Bring['ms'] {
	const ms = unitKind(unit) === 'time' && unitConverter(unit, 'ms');
	if (!ms || scaled || dated === 'all') return undefined;
	if (!dated) return ms;
	return (n) => {
		const at = ms(n);
		return at >= RECENT.from && at < RECENT.to ? undefined : at;
	};
}

/**
 * Finds the unit the others convert into by multiplying, among those an option can name, so the
 * column can say what it counts in: nanoseconds and seconds meet in microseconds.
 */
function finestUnit(units: readonly string[]): string {
	const least = meetingUnit(units);
	if (isOneOf(FORMAT_UNITS, least)) return least;
	const nameable = FORMAT_UNITS.filter((u) => (unitRatio(u, least) ?? 0) > 1);
	return nameable.length ? meetingUnit(nameable) : least;
}

const isCounted = (p: CountedPart): p is Counted => typeof p === 'object';

/** Works out the units of a formula's parts. */
export function planUnits(
	node: Node,
	inputs: FormulaInputs,
	scope: readonly string[] = []
): UnitPlan {
	const walk = new UnitWalk(inputs);
	const result = walk.at(node, scope);
	const quotient = (n: Node, at: readonly string[]): boolean =>
		(n.type === 'binary' && n.op === '/' && readsUnit(n.right, at, inputs))
		|| sources(n, at).some(([part, s]) => quotient(part, s));
	const percents = walk.percentsIn(node);
	return {
		meetings: walk.meetings,
		fields: walk.fields,
		asWritten: walk.asWritten,
		quotient: quotient(node, scope),
		...(walk.lost && { lost: walk.lost }),
		...(walk.dropped(node) && { dropped: walk.dropped(node) }),
		percentsIn: (part) => walk.percentsIn(part),
		...(percents && { percents }),
		...(isCounted(result) && { result })
	};
}

class UnitWalk {
	readonly meetings = new Map<Node, Meeting>();
	readonly fields = new Map<Node, readonly string[]>();
	readonly asWritten = new Set<Node>();
	lost: LostUnit | undefined;
	/** Holds the unit a product by a written number dropped, as hours times 45 may be pay. */
	readonly #dropped = new Map<Node, string>();
	/** Holds the scope each part was met in. */
	readonly #scopes = new Map<Node, readonly string[]>();
	/** Holds what each part counts in. */
	readonly #parts = new Map<Node, CountedPart>();
	readonly #inputs: FormulaInputs;

	constructor(inputs: FormulaInputs) {
		this.#inputs = inputs;
	}

	/** Names the unit a part may count in, though nothing says so for certain. */
	dropped(node: Node): string | undefined {
		if (node.type === 'unary') return this.dropped(node.operand);
		const path = pathOf(node, this.#scopes.get(node) ?? []);
		return path?.length === 1
			? this.#inputs.dropped(path[0])
			: this.#dropped.get(node);
	}

	/** Notes a comparison whose parts read a field that orders as it is written. */
	#order(node: Node, nodes: readonly Node[], scope: readonly string[]) {
		if (
			nodes.some((n) =>
				fieldsIn(n, scope).some(([column, ...below]) =>
					this.#inputs.asWritten(column, ...below)
				)
			)
		)
			this.asWritten.add(node);
	}

	/**
	 * Says how a part's number counts the hundredths of percentages written as text, 20 for `20%`: until it is
	 * divided by 100, a product with it is a hundred times too much. Undefined where it doesn't.
	 */
	percentsIn(node: Node): Percents | undefined {
		const scope = this.#scopes.get(node) ?? [];
		const path = pathOf(node, scope);
		if (path) {
			const [column, ...below] = path;
			const form =
				column === undefined
					? undefined
					: this.#inputs.percentText(column, ...below);
			return form && { fields: [node], ...form };
		}
		switch (node.type) {
			case 'binary': {
				const { op, left, right } = node;
				if (op === '+' || op === '-') return this.#percentsOf([left, right]);
				if (op === '%') return this.percentsIn(left);
				if (op !== '*' && op !== '/') return undefined;
				const chain = chainOf(node, (n) => this.percentsIn(n));
				const [only] = chain.percents;
				// `tax / 100` is a share; `tax * 2` and `tax / months` still count hundredths.
				return chain.net === 1 && !chain.others && !chain.down
					? only
					: undefined;
			}
			case 'call': {
				const { name, args } = node;
				if (!KEEPS_UNIT.has(name)) return undefined;
				if (VARIADIC.has(name) && args.length > 1)
					return this.#percentsOf(args);
				const first = args[0] && this.percentsIn(args[0]);
				// Rounded, `1 + tax` isn't what `1 + tax / 100` is.
				return first?.form === 'parts' && ROUNDS.includes(name)
					? { ...first, form: 'unsure' }
					: first;
			}
			case 'ternary':
				return this.#percentsOf([node.then, node.otherwise]);
			case 'list':
				return this.#percentsOf(node.items);
			case 'unary':
				return this.percentsIn(node.operand);
			case 'every':
			case 'where':
			case 'index':
				return this.percentsIn(node.object);
			case 'each':
				return this.percentsIn(node.body);
			default:
				return undefined;
		}
	}

	/** Says how parts that add up, or of which one is picked, count hundredths together. */
	#percentsOf(nodes: readonly Node[]): Percents | undefined {
		const found = nodes.map((n) => this.percentsIn(n));
		const fields = found.flatMap((p) => p?.fields ?? []);
		if (!fields.length) return undefined;
		const some = found.every((p) => !p || p.some) && { some: true as const };
		const forms = new Set(
			nodes.map((n, i): Percents['form'] | undefined => {
				if (found[i]) return found[i].form;
				const written = writtenNumber(n);
				if (written === 0 || n.type === 'null') return undefined;
				// `1 + tax` means the whole and a share of it, `100 - tax` the same in hundredths.
				if (written !== undefined)
					return Math.abs(written) === 1 ? 'parts' : 'whole';
				// Converted to percent where its unit is known; else nothing says what it counts.
				const part = this.#parts.get(n);
				return part
					&& isCounted(part)
					&& part.sure
					&& this.#meetsIn(nodes) === 'percent'
					? 'whole'
					: 'unsure';
			})
		);
		forms.delete(undefined);
		// `1 + tax`: the percentage beside the 1 is a whole of its own.
		const one =
			forms.has('parts')
			&& nodes.every(
				(n, i) => found[i] || Math.abs(writtenNumber(n) ?? 1) === 1
			);
		if (forms.has('unsure')) return { fields, form: 'unsure', ...some };
		if (one) return { fields, form: 'parts', ...some };
		return { fields, form: forms.has('parts') ? 'unsure' : 'whole', ...some };
	}

	/** Names the one unit parts meet in; undefined where they don't. */
	#meetsIn(nodes: readonly Node[]): string | undefined {
		const units = nodes.flatMap((n) => {
			const part = this.#parts.get(n);
			return part && isCounted(part) ? [part.unit] : [];
		});
		return units.length ? finestUnit([...new Set(units)]) : undefined;
	}

	/** Works out what a part counts in, `scope` the list item its names are fields of. */
	at(node: Node, scope: readonly string[]): CountedPart {
		this.#scopes.set(node, scope);
		const part = this.#at(node, scope);
		this.#parts.set(node, part);
		return part;
	}

	#at(node: Node, scope: readonly string[]): CountedPart {
		const path = pathOf(node, scope);
		if (path) {
			conditionsAlong(node, scope, (n, s) => this.at(n, s));
			if (path.length > 1) this.fields.set(node, path);
			return path.length ? this.#field(path) : undefined;
		}
		switch (node.type) {
			case 'number':
				return node.value === 0 ? 'nothing' : undefined;
			case 'text':
			case 'null':
				return 'nothing';
			case 'duration':
				return SPAN;
			case 'list': {
				const parts = node.items.map((n) => this.at(n, scope));
				const [first] = parts;
				return isCounted(first)
					&& parts.every((p) => isCounted(p) && p.unit === first.unit)
					? first
					: undefined;
			}
			case 'every':
			case 'index':
			case 'where':
			case 'each':
				return overList(node, scope, (n, s) => this.at(n, s));
			case 'call':
				return this.#call(node, scope);
			case 'unary': {
				const part = this.at(node.operand, scope);
				return node.op === '-' ? part : undefined;
			}
			case 'ternary':
				this.at(node.test, scope);
				return this.#meet(node, [node.then, node.otherwise], scope);
			case 'binary':
				return this.#binary(node, scope);
			default:
				for (const n of childrenOf(node)) this.at(n, scope);
				return undefined;
		}
	}

	#field([column, ...below]: string[]): CountedPart {
		const computed = below.length ? undefined : this.#inputs.unit(column);
		if (computed) return computed;
		const name = nameOf([column, ...below]);
		const options = this.#inputs.options(column, ...below);
		const stated = statedUnit(name, options);
		const dated = stated && momentsIn(name, options);
		return dated ? { ...stated, dated } : stated;
	}

	#call(node: NodeOf<'call'>, scope: readonly string[]): CountedPart {
		const { args } = node;
		if (node.name === 'min' || node.name === 'max')
			this.#order(node, args, scope);
		const list = args.length === 1 && args[0].type === 'list' && args[0].items;
		if (KEEPS_UNIT.has(node.name)) {
			// The items of a list written out meet in the function that adds them up or picks one.
			if (list) {
				return this.#meet(node, list, scope);
			}
			if (VARIADIC.has(node.name)) {
				return this.#meet(node, args, scope);
			}
		}
		const [first] = args.map((n) => this.at(n, scope));
		if (node.name === 'since') return SPAN;
		return KEEPS_UNIT.has(node.name) ? first : undefined;
	}

	#binary(node: NodeOf<'binary'>, scope: readonly string[]): CountedPart {
		const { op, left, right } = node;
		switch (op) {
			case '&&':
			case '||':
				this.at(left, scope);
				this.at(right, scope);
				return undefined;
			case '*':
			case '/':
				return this.#scaled(node, scope);
			case '+':
			case '%':
				return this.#meet(node, [left, right], scope);
			case '-': {
				const rest = this.#meet(node, [left, right], scope);
				// A day less a day. Inside a list, what a name holds isn't looked up.
				return rest === undefined
					&& !scope.length
					&& this.#inputs.gives(node) === 'duration'
					&& [left, right].every((n) => DATES.has(this.#inputs.gives(n)))
					? SPAN
					: rest;
			}
			case 'in':
				// Each value of a list written out is compared on its own.
				if (right.type === 'list')
					for (const item of right.items) this.#meet(item, [left, item], scope);
				else this.#meet(node, [left, right], scope);
				return undefined;
			default:
				this.#order(node, [left, right], scope);
				this.#meet(node, [left, right], scope);
				return undefined;
		}
	}

	/** Works out what a product or a quotient counts in: what its one part with a unit does, unless it may be converted by hand. */
	#scaled(node: NodeOf<'binary'>, scope: readonly string[]): CountedPart {
		const { op, left, right } = node;
		const inputs = this.#inputs;
		const a = this.at(left, scope);
		const b = this.at(right, scope);
		const after = writtenNumber(right);
		const before = op === '*' ? writtenNumber(left) : undefined;
		if (
			(after !== undefined && converts(after, left, scope, inputs))
			|| (before !== undefined && converts(before, right, scope, inputs))
		)
			return undefined;
		// A product of two units has another, and so has anything divided by one.
		if (
			isCounted(b) || readsUnit(right, scope, inputs)
				? op === '/' || isCounted(a) || readsUnit(left, scope, inputs)
				: !isCounted(a)
		)
			return undefined;
		const one = isCounted(a) ? a : b;
		const written = after ?? before;
		// A name says less than an option: hours times a rate is pay.
		if (!isCounted(one) || one.named) {
			if (isCounted(one) && written !== undefined)
				this.#dropped.set(node, one.unit);
			return undefined;
		}
		// A percentage of an amount is no percentage once a number scales it, nor is one made a share: a yearly
		// rate over 1200, a monthly one.
		if (
			one.unit === 'percent'
			&& (written === undefined
				? one.by !== undefined
				: !(one.sure || one.some)
					|| (op === '/' ? hundredsIn : hundredsUnder)(written))
		)
			return undefined;
		// A percentage of a column is as much of what that column counts.
		if (written === undefined)
			return unitKind(one.unit) === 'percent'
				? undefined
				: { ...one, sure: false };
		const by = (one.by ?? 1) * (op === '/' ? 1 / written : written);
		const kind = unitKind(one.unit);
		return kind && STEPS[kind].some((step) => isStep(by, step))
			? undefined
			: { ...one, by };
	}

	/** Works out what parts that meet count in together, noting what to do with the values where units differ. */
	#meet(
		node: Node,
		nodes: readonly Node[],
		scope: readonly string[]
	): CountedPart {
		const parts = nodes.map((n) => this.at(n, scope));
		const known = parts.flatMap((p, i) =>
			isCounted(p) ? [{ ...p, node: nodes[i] }] : []
		);
		if (!known.length)
			return parts.every((p) => p === 'nothing') ? 'nothing' : undefined;
		const sure = known.filter((k) => k.sure);
		const part = nodes.find(
			(n, i) => parts[i] === undefined && this.dropped(n)
		);
		if (part && sure.length) this.lost ??= { part, unit: this.dropped(part)! };
		const units = [...new Set(sure.map((k) => k.unit))];
		const adds =
			(node.type === 'binary' && node.op === '+')
			|| (node.type === 'call' && node.name === 'sum');
		const clash = clashOf(sure, adds);
		if (clash) {
			this.meetings.set(node, { clash });
			return undefined;
		}
		const spans = known.some((k) => k.span);
		const unit = units.length > 1 ? finestUnit(units) : known[0].unit;
		if (units.length > 1 || spans || this.#mayMeetSpan(nodes, parts))
			this.meetings.set(node, {
				spans,
				brings: parts.map((p) =>
					isCounted(p) && p.sure && !p.span
						? {
								count:
									p.unit === unit ? undefined : unitConverter(p.unit, unit),
								ms: msOf(p)
							}
						: {}
				)
			});
		// Beside a part of no known unit, or one that may be converted by hand, nothing says what they count in.
		if (
			parts.includes(undefined)
			|| (known.length > sure.length && known.some((k) => k.unit !== unit))
		)
			return undefined;
		const every = (has: (k: Counted) => unknown) => known.every(has);
		// A moment less a moment is a span.
		const dated =
			node.type === 'binary' && node.op === '-' && every((k) => k.dated)
				? undefined
				: known.find((k) => k.dated)?.dated;
		return {
			unit: spans ? 'ms' : unit,
			sure: every((k) => k.sure),
			...(known.some((k) => k.some) && { some: true as const }),
			...(every((k) => k.named) && { named: true as const }),
			...(spans && { span: true as const }),
			...(dated && { dated }),
			...(known.some((k) => k.scaled) && { scaled: true as const })
		};
	}

	/** Tells whether a number that counts time stands beside a part that may give a date or a span: any but a written number. */
	#mayMeetSpan(nodes: readonly Node[], parts: readonly CountedPart[]): boolean {
		return (
			parts.some((p) => isCounted(p) && p.sure && msOf(p))
			&& parts.some(
				(p, i) => p === undefined && writtenNumber(nodes[i]) === undefined
			)
		);
	}
}

/**
 * Finds two parts whose units don't convert into each other, or of which a `multiplier` scales one. Two scales of
 * temperature convert to compare, not where a formula `adds` them: 20 °C and 68 °F are no 40 °C.
 */
function clashOf(
	parts: readonly (Counted & { node: Node })[],
	adds: boolean
): Clash | undefined {
	for (const [i, a] of parts.entries())
		for (const b of parts.slice(i + 1))
			if (
				a.unit !== b.unit
				&& (a.scaled
					|| b.scaled
					|| !unitConverter(a.unit, b.unit)
					|| (adds && unitKind(a.unit) === 'temperature'))
			)
				return {
					left: a.node,
					leftUnit: a.unit,
					right: b.node,
					rightUnit: b.unit
				};
	return undefined;
}
