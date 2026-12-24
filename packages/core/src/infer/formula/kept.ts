// The options a formula's column keeps from the columns it reads, as its values keep their currency:
// what a number counts in (`multiplier`, `sourceUnit`), its digits (`decimals`) and a date's style
// (`dateFormat`). Each is kept only where the arithmetic keeps its meaning: a written number that
// is a step between two units may convert the value by hand, and then nothing says what it counts in.
// An option set on the formula's own column wins over what is kept.
import type { FieldOptions } from '../aui';
import { EACH } from '../guards';
import { keyWords } from '../keys';
import {
	isBitrateUnit,
	namesBytes,
	statedBitrate
} from '../values/bytes-and-rates';
import {
	isDurationUnit,
	statedUnitMs,
	UNIT_MS_LAST
} from '../values/durations';
import { multiplierOf } from '../values/multiplier';
import type { DateFormat } from '../values';
import type { ResultKind } from './run';
import { parseFormula, type Node } from './syntax';

/** Orders the date styles from the least detail to the most: of two inputs' styles, the later wins. */
const DATE_DETAIL: readonly DateFormat[] = ['month', 'date', 'datetime', 'iso'];

/**
 * Says what a part of a formula brings to one option: the option's value; a column without it
 * (`unset`); a number written in the formula (`literal`, `zero`); a value it no longer holds for
 * (`lost`); or nothing to do with it (`nothing`: a text, a span of time).
 */
type Part<T> = { set: T } | 'unset' | 'literal' | 'zero' | 'lost' | 'nothing';

const isSet = <T>(p: Part<T>): p is { set: T } => typeof p === 'object';

interface Rule<T> {
	/** Holds what it applies to: the kinds of result that keep it. */
	kinds: readonly ResultKind[];
	/** Lists the functions whose result keeps it from their values. */
	functions: ReadonlySet<string>;
	/** Gives what two values that differ make in a sum; unset where they make nothing. */
	differ?(a: T, b: T): T | undefined;
	/** Gives what a value makes in a sum with a column without the option, or with a written number. */
	beside(value: T, other: 'unset' | 'literal', kind: ResultKind): Part<T>;
	/** Says a ratio of two columns with the same value has none left, and reads right as written. */
	cancels?: boolean;
	/** Says it names a unit: a product of two units has another, and so has anything divided by one. */
	unit?: boolean;
}

const NUMBERS: readonly ResultKind[] = ['number', 'money'];
/** Lists the functions that give one of their values, or their values added up: the unit stays. */
const PICKS = ['abs', 'sum', 'avg', 'min', 'max', 'first', 'last', 'firstOf'];
const ROUNDS = ['round', 'floor', 'ceil'];
const lose = () => 'lost' as const;

/** Lists the options kept, each with its rule. */
const KEPT: {
	multiplier: Rule<number>;
	sourceUnit: Rule<NonNullable<FieldOptions['sourceUnit']>>;
	decimals: Rule<number>;
	dateFormat: Rule<DateFormat>;
} = {
	multiplier: {
		kinds: NUMBERS,
		functions: new Set([...PICKS, ...ROUNDS, 'amount']),
		beside: lose,
		cancels: true
	},
	sourceUnit: {
		// A span a formula works out is in milliseconds already, whatever its inputs counted in.
		kinds: ['number'],
		functions: new Set([...PICKS, ...ROUNDS]),
		beside: lose,
		unit: true
	},
	decimals: {
		kinds: NUMBERS,
		// Not the rounding ones: they say how many digits there are.
		functions: new Set([...PICKS, 'amount']),
		differ: Math.max,
		// A written number has no digits of its own to keep; a column does, which may be more.
		beside: (value, other) => (other === 'literal' ? { set: value } : 'lost')
	},
	dateFormat: {
		kinds: ['day', 'moment'],
		functions: new Set([
			...['min', 'max', 'first', 'last', 'firstOf', 'date', 'addDays'],
			...['addMonths', 'startOfWeek', 'startOfMonth', 'startOfYear']
		]),
		differ: (a, b) => {
			const [i, j] = [DATE_DETAIL.indexOf(a), DATE_DETAIL.indexOf(b)];
			return i < 0 || j < 0 ? undefined : DATE_DETAIL[Math.max(i, j)];
		},
		// A column without a style shows its whole date: the other's stays only where it says more.
		beside: (value, _, kind) =>
			DATE_DETAIL.indexOf(value)
			> DATE_DETAIL.indexOf(kind === 'day' ? 'date' : 'datetime')
				? { set: value }
				: 'unset'
	}
};

/** Holds what one of each scale of a percentage is in basis points. */
const PERCENT_SIZES: Partial<Record<string, number>> = {
	fraction: 10_000,
	percent: 100,
	bp: 1
};

/** Lists what a step between two units can be: each size of a unit over each smaller one. */
const stepsBetween = (sizes: readonly number[]) =>
	sizes.flatMap((a) => sizes.filter((b) => b < a).map((b) => a / b));

const TIME_STEPS = stepsBetween(Object.values(UNIT_MS_LAST));
const PERCENT_STEPS = stepsBetween(Object.values(PERCENT_SIZES) as number[]);
/** Lists the steps between sizes and rates: thousands as their units are named, 1024 as data often counts them. */
const SIZE_STEPS = [1, 2, 3, 4, 5].flatMap((k) => [1000 ** k, 1024 ** k]);

/** Lists the steps between the units of what a column counts; undefined where it says no unit. */
function unitSteps(
	name: string,
	options: FieldOptions | undefined
): readonly number[] | undefined {
	const unit = options?.sourceUnit;
	const format = options?.format;
	const words = keyWords(name);
	if (
		isDurationUnit(unit)
		|| format === 'duration'
		|| statedUnitMs(words) !== undefined
	)
		return TIME_STEPS;
	if ((unit && PERCENT_SIZES[unit] !== undefined) || format === 'percent')
		return PERCENT_STEPS;
	return isBitrateUnit(unit)
		|| format === 'bytes'
		|| namesBytes(words)
		|| statedBitrate(words)
		? SIZE_STEPS
		: undefined;
}

/** Tells whether `n` is `step` or one of it, as a binary fraction holds either. */
const isStep = (n: number, step: number) =>
	[step, 1 / step].some(
		(s) => Math.abs(Math.abs(n) - Math.abs(s)) <= Math.abs(s) * 1e-9
	);

/** Gives the number a part made of written numbers alone comes to. */
function writtenNumber(node: Node): number | undefined {
	if (node.type === 'number') return node.value;
	if (node.type === 'unary') {
		const n = node.op === '-' ? writtenNumber(node.operand) : undefined;
		return n === undefined ? undefined : -n;
	}
	if (node.type !== 'binary') return undefined;
	const a = writtenNumber(node.left);
	const b = writtenNumber(node.right);
	if (a === undefined || b === undefined) return undefined;
	if (node.op === '*') return a * b;
	if (node.op === '/') return a / b;
	if (node.op === '+') return a + b;
	return node.op === '-' ? a - b : undefined;
}

/** Gives the scope of what an `each` works out for every item of its list. */
function itemScope(
	node: Extract<Node, { type: 'each' }>,
	scope: readonly string[]
) {
	const list = pathOf(node.object, scope) ?? [...scope];
	return list.at(-1) === EACH ? list : [...list, EACH];
}

/** Lists the parts a part's value comes from, each with its scope: a condition is none. */
function sources(
	node: Node,
	scope: readonly string[]
): [Node, readonly string[]][] {
	const within = (...nodes: Node[]) =>
		nodes.map((n): [Node, readonly string[]] => [n, scope]);
	switch (node.type) {
		case 'list':
			return within(...node.items);
		case 'field':
		case 'every':
		case 'where':
		case 'index':
			return within(node.object);
		case 'each':
			return [[node.body, itemScope(node, scope)]];
		case 'call':
			return within(...node.args);
		case 'unary':
			return within(node.operand);
		case 'ternary':
			return within(node.then, node.otherwise);
		case 'binary':
			return within(node.left, node.right);
		default:
			return [];
	}
}

/** Lists the fields a part's value comes from. */
function fieldsIn(node: Node, scope: readonly string[]): string[][] {
	const path = pathOf(node, scope);
	return path
		? [path]
		: sources(node, scope).flatMap(([n, s]) => fieldsIn(n, s));
}

/** Gives a field's name, unit and options, as the inputs know them. */
function field(inputs: KeptInputs, [column, ...below]: string[]) {
	const options = inputs.options(column, ...below);
	const name = [column, ...below].findLast((s) => s !== EACH)!;
	return { options, steps: unitSteps(name, options) };
}

/** Tells whether a part reads a column that says what unit it counts in. */
const readsUnit = (node: Node, scope: readonly string[], inputs: KeptInputs) =>
	fieldsIn(node, scope).some((path) => {
		const { options, steps } = field(inputs, path);
		return !!steps || options?.sourceUnit !== undefined;
	});

/**
 * Tells whether times or divided by `n` may turn what `node` reads into another unit: `n` is a step
 * between two units of its kind, or the multiplier that scales it.
 */
const converts = (
	n: number,
	node: Node,
	scope: readonly string[],
	inputs: KeptInputs
) =>
	fieldsIn(node, scope).some((path) => {
		const { options, steps = [] } = field(inputs, path);
		const multiplier = multiplierOf(options);
		return [...steps, ...(multiplier === undefined ? [] : [multiplier])].some(
			(step) => isStep(n, step)
		);
	});

/** Lists the functions that take several values, not one and what to do with it. */
const VARIADIC = new Set(['min', 'max', 'firstOf']);

/** Holds what a walk over a formula asks about its inputs. */
export interface KeptInputs {
	/** Gives the options of a column, or of a field below it (`lines`, EACH, `total`). */
	options(column: string, ...below: string[]): FieldOptions | undefined;
	/** Says what a column holds, as formulas read it. */
	kind(column: string): string;
}

/** Gives where a part that names a field reads it, below `scope`; undefined for any other part. */
function pathOf(node: Node, scope: readonly string[]): string[] | undefined {
	switch (node.type) {
		case 'name':
			return [...scope, node.name];
		case 'self':
			return scope.length ? [...scope] : undefined;
		case 'field': {
			const at = pathOf(node.object, scope);
			return at && [...at, node.name];
		}
		case 'every':
		case 'where':
		case 'index': {
			const at = pathOf(node.object, scope);
			return at && (at.at(-1) === EACH ? at : [...at, EACH]);
		}
		default:
			return undefined;
	}
}

/** Works out what one option's `rule` keeps through a formula that gives `kind`. */
function walk<T>(
	node: Node,
	rule: Rule<T>,
	kind: ResultKind,
	leaf: (path: string[]) => Part<T>,
	inputs: KeptInputs
): Part<T> {
	/** Combines two values either of which the result may be, or that add up to it. */
	const add = (a: Part<T>, b: Part<T>): Part<T> => {
		if (a === 'nothing' || a === 'zero') return b;
		if (b === 'nothing' || b === 'zero') return a;
		if (a === 'lost' || b === 'lost') return 'lost';
		if (isSet(a) && isSet(b)) {
			if (a.set === b.set) return a;
			const one = rule.differ?.(a.set, b.set);
			return one === undefined ? 'lost' : { set: one };
		}
		if (isSet(a)) return rule.beside(a.set, b as 'unset' | 'literal', kind);
		if (isSet(b)) return rule.beside(b.set, a, kind);
		return a === 'unset' ? a : b;
	};
	const all = (nodes: readonly Node[], scope: readonly string[]) =>
		nodes.reduce<Part<T>>((sum, n) => add(sum, at(n, scope)), 'nothing');
	const at = (n: Node, scope: readonly string[]): Part<T> => {
		const path = pathOf(n, scope);
		if (path) return leaf(path);
		switch (n.type) {
			case 'number':
				return n.value === 0 ? 'zero' : 'literal';
			case 'list':
				return all(n.items, scope);
			case 'field':
			case 'every':
			case 'where':
			case 'index':
				return at(n.object, scope);
			case 'each':
				return at(n.body, itemScope(n, scope));
			case 'call':
				if (!rule.functions.has(n.name)) return 'unset';
				return all(VARIADIC.has(n.name) ? n.args : n.args.slice(0, 1), scope);
			case 'unary':
				return n.op === '-' ? at(n.operand, scope) : 'nothing';
			case 'ternary':
				return add(at(n.then, scope), at(n.otherwise, scope));
			case 'binary': {
				const { op } = n;
				if (op !== '+' && op !== '-' && op !== '*' && op !== '/')
					return op === '%' ? 'lost' : 'nothing';
				const a = at(n.left, scope);
				const b = at(n.right, scope);
				if (op === '+' || op === '-') return add(a, b);
				if (a === 'lost' || b === 'lost') return 'lost';
				const factor = writtenNumber(n.right);
				const before = op === '*' ? writtenNumber(n.left) : undefined;
				if (
					(factor !== undefined && converts(factor, n.left, scope, inputs))
					|| (before !== undefined && converts(before, n.right, scope, inputs))
				)
					return 'lost';
				if (
					rule.unit
					&& readsUnit(n.right, scope, inputs)
					&& (op === '/' || readsUnit(n.left, scope, inputs))
				)
					return 'lost';
				// Two scaled columns multiplied count in neither's scale, and so does one divided by.
				if (op === '*') {
					if (isSet(a)) return isSet(b) ? 'lost' : a;
					return isSet(b) ? b : 'unset';
				}
				if (!isSet(b)) return isSet(a) ? a : 'unset';
				return rule.cancels && isSet(a) && a.set === b.set ? 'unset' : 'lost';
			}
			default:
				return 'nothing';
		}
	};
	return at(node, []);
}

/**
 * Says what `formula` gives, `kind` as its values came out: a span of time divided by a column with a
 * unit is a plain number, though the run takes that column for a bare one.
 */
export function quotientKind(
	formula: string,
	kind: ResultKind,
	inputs: KeptInputs
): ResultKind {
	if (kind !== 'duration') return kind;
	const { node, problems } = parseFormula(formula);
	const byUnit = (n: Node, scope: readonly string[]): boolean =>
		(n.type === 'binary' && n.op === '/' && readsUnit(n.right, scope, inputs))
		|| sources(n, scope).some(([part, s]) => byUnit(part, s));
	return !problems.length && byUnit(node, []) ? 'number' : kind;
}

/**
 * Gives the options the column of `formula` keeps from the columns it reads, `kind` what it gives:
 * none for a mistake, or where nothing is kept.
 */
export function keptOptions(
	formula: string,
	kind: ResultKind,
	inputs: KeptInputs
): FieldOptions {
	const { node, problems } = parseFormula(formula);
	const kept: FieldOptions = {};
	if (problems.length) return kept;
	for (const option of Object.keys(KEPT) as (keyof typeof KEPT)[]) {
		const rule = KEPT[option] as Rule<unknown>;
		if (!rule.kinds.includes(kind)) continue;
		const leaf = ([column, ...below]: string[]): Part<unknown> => {
			// Among dates, a number or a span beside them says nothing of their style.
			if (option === 'dateFormat' && !below.length) {
				const holds = inputs.kind(column);
				if (holds === 'number' || holds === 'duration') return 'nothing';
			}
			const value = inputs.options(column, ...below)?.[option];
			// A multiplier of 1 changes no number.
			return value === undefined || (option === 'multiplier' && value === 1)
				? 'unset'
				: { set: value };
		};
		const part = walk(node, rule, kind, leaf, inputs);
		if (!isSet(part)) continue;
		// A day has no time of day to show.
		if (kind === 'day' && part.set === 'datetime') continue;
		Object.assign(kept, { [option]: part.set });
	}
	return kept;
}
