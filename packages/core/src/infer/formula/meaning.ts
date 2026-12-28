// Works out what a formula's numbers mean, before any item runs: how much one of them stands for (its scale), which
// column it reads as, and the look it takes over. Where parts of different scales meet, it says how to bring one to
// the other's. The numbers themselves stay as the file counts them: a type describes a number and never changes it.
import type { FieldOptions } from '../aui-options';
import { certain } from '../values/multiplier';
import { minorDigits } from '../values/money';
import type { DateFormat } from '../values';
import {
	conditionsAlong,
	itemScope,
	overList,
	pathOf,
	writtenNumber
} from './paths';
import type { ResultKind } from './run';
import { childrenOf, type Node, type NodeOf } from './syntax';
import { converts, PICKS, ROUNDS, type FormulaInputs } from './units';

/** Says how much one written number stands for: 0.01 for cents; `minor` for the smallest unit of each row's currency, as yen have no cents. */
export type Scale = number | 'minor';

/** Gives a scale as a number, for an amount in `currency`. */
export const scaleAt = (scale: Scale, currency: string | undefined): number =>
	scale === 'minor' ? 10 ** -minorDigits(currency) : scale;

/** Says what a field's numbers stand for, as its options, its name and its items tell. */
export interface FieldMeaning {
	scale: Scale;
	/** Says an option states the scale; else the name does, or nothing. */
	stated?: true;
	/** Says it is an amount of money. */
	amount?: true;
	/** Says its name or an option gives it a unit, so it is no bare number. */
	unit?: true;
	/** Says it is a column of moments, in which a number is none. */
	moments?: true;
	options?: FieldOptions;
}

/** Names the field a part reads as: its name says its currency, and how its cells show. */
interface Named {
	name: string;
	options?: FieldOptions;
}

/** Says what a part's numbers mean. */
export interface Meaning extends FieldMeaning {
	/** Names the field it reads as, where it still is one of its values or an amount like them. */
	as?: Named;
	/** Says it is one of the field's own values, not one worked out from them. */
	own?: true;
	/** Says it may be an amount in one item and another number in the next: each value says what it is. */
	mixed?: true;
}

/** Says what a part is: a meaning; a number written in the formula; a 0 or no number at all, which fits everywhere. */
type Part = Meaning | 'literal' | 'nothing';

/** Says how one of several values that meet joins the others. */
export interface Brought {
	/** Turns its number into the scale they meet in, for an amount in `currency`. */
	scale?: (currency: string | undefined) => number;
	/** Says a bare number is an amount like the others: in the currency this field has in the item. */
	like?: Named;
	/** Says only an amount with its currency is turned: what is written as text. */
	money?: true;
}

export interface MeaningPlan {
	result?: Meaning;
	/** Holds how the values that meet join, by the operator, call or list item where they do, in their order. */
	brings: ReadonlyMap<Node, readonly Brought[]>;
	/** Holds the sums of an amount in cents and a number nobody gave a unit, which are refused, with what each side is. */
	refused: ReadonlyMap<Node, readonly ('money' | 'number')[]>;
}

const isMeaning = (p: Part): p is Meaning => typeof p === 'object';
const ONE: Meaning = { scale: 1 };

/** Lists the functions that give one of their values as it is. */
const PICKING = new Set(['min', 'max', 'firstOf', 'first', 'last']);
const COMPARING = new Set(['==', '!=', '<', '<=', '>', '>=']);
/** Lists the functions whose result means what their first value does. */
const KEEPS = new Set([...PICKS, ...ROUNDS]);

/** Finds the scale parts meet in: the finest, so one is multiplied and none loses digits. */
const finest = (scales: readonly Scale[]): Scale =>
	scales.includes('minor') ? 'minor' : Math.min(...(scales as number[]));

export function planMeaning(
	node: Node,
	inputs: FormulaInputs,
	scope: readonly string[] = []
): MeaningPlan {
	const walk = new MeaningWalk(inputs);
	const result = walk.at(node, scope);
	return {
		brings: walk.brings,
		refused: walk.refused,
		...(isMeaning(result) && { result })
	};
}

class MeaningWalk {
	readonly brings = new Map<Node, readonly Brought[]>();
	readonly refused = new Map<Node, readonly ('money' | 'number')[]>();
	readonly #inputs: FormulaInputs;

	constructor(inputs: FormulaInputs) {
		this.#inputs = inputs;
	}

	at(node: Node, scope: readonly string[]): Part {
		const path = pathOf(node, scope);
		if (path) {
			conditionsAlong(node, scope, (n, s) => this.at(n, s));
			return path.length ? this.#field(path) : ONE;
		}
		if (writtenNumber(node) !== undefined)
			return writtenNumber(node) === 0 ? 'nothing' : 'literal';
		switch (node.type) {
			case 'text':
			case 'null':
				return 'nothing';
			case 'list':
				return this.#meet(node, node.items, scope, 'pick');
			case 'every':
			case 'index':
			case 'where':
			case 'each':
				return overList(node, scope, (n, s) => this.at(n, s));
			case 'ternary':
				this.at(node.test, scope);
				return this.#meet(node, [node.then, node.otherwise], scope, 'choose');
			case 'unary': {
				const part = this.at(node.operand, scope);
				return node.op === '-' && isMeaning(part) ? worked(part) : part;
			}
			case 'call':
				return this.#call(node, scope);
			case 'binary':
				return this.#binary(node, scope);
			default:
				for (const n of childrenOf(node)) this.at(n, scope);
				return ONE;
		}
	}

	#field(path: string[]): Meaning {
		const [column, ...below] = path;
		const found = this.#inputs.meaning(column, ...below);
		return { ...found, own: true };
	}

	/** Tells whether a part reads a column of moments. */
	#moments(node: Node, scope: readonly string[]) {
		const [column, ...below] = pathOf(node, scope) ?? [];
		return (
			column !== undefined && this.#inputs.meaning(column, ...below).moments
		);
	}

	#call(node: NodeOf<'call'>, scope: readonly string[]): Part {
		const { name, args } = node;
		const [first] = args;
		const items =
			args.length === 1 && first.type === 'list' ? first.items : undefined;
		if (PICKING.has(name) && (items || args.length > 1))
			return this.#meet(
				node,
				items ?? args,
				scope,
				name === 'min' || name === 'max' ? 'pick' : 'choose'
			);
		if (items && (name === 'sum' || name === 'avg'))
			return this.#meet(node, items, scope, 'add');
		const parts = args.map((n) => this.at(n, scope));
		const [part] = parts;
		if (!part) return ONE;
		// Written as text, an amount is whole.
		if (name === 'string' || name === 'join')
			this.brings.set(
				node,
				parts.map((p) =>
					isMeaning(p) && p.scale !== 1
						? { money: true, scale: (c) => scaleAt(p.scale, c) }
						: {}
				)
			);
		if (name === 'amount' && isMeaning(part))
			return { scale: part.scale, ...(part.stated && { stated: true }) };
		if (!KEEPS.has(name)) return ONE;
		return isMeaning(part) && !PICKING.has(name) ? worked(part) : part;
	}

	#binary(node: NodeOf<'binary'>, scope: readonly string[]): Part {
		const { op, left, right } = node;
		if (op === '*' || op === '/') return this.#scaled(node, scope);
		if (op === '-' && this.#moments(left, scope) && this.#moments(right, scope))
			this.refused.set(node, ['number', 'number']);
		if (op === '+' || op === '-' || op === '%')
			return this.#meet(
				node,
				[left, right],
				scope,
				op === '%' ? 'compare' : 'add'
			);
		if (op === 'in' && right.type === 'list')
			for (const item of right.items)
				this.#meet(item, [left, item], scope, 'compare');
		else if (COMPARING.has(op) || op === 'in')
			this.#meet(node, [left, right], scope, 'compare');
		else for (const n of [left, right]) this.at(n, scope);
		return ONE;
	}

	/** Works out a product or a quotient: a number written beside it scales the amount, or makes it whole by hand. */
	#scaled(node: NodeOf<'binary'>, scope: readonly string[]): Part {
		const { op, left, right } = node;
		const [a, b] = [this.at(left, scope), this.at(right, scope)];
		const after = writtenNumber(right);
		const factor = after ?? (op === '*' ? writtenNumber(left) : undefined);
		if (factor !== undefined) {
			const [part, from] = after === undefined ? [b, right] : [a, left];
			if (!isMeaning(part)) return part;
			const { scale } = part;
			// Two decimal places, whichever currency: what someone writes by hand.
			const step = scale === 'minor' ? 0.01 : scale;
			if (
				step !== 1
				&& [step, 1 / step].some((s) => Math.abs(factor - s) <= s * 1e-9)
			)
				return {
					...worked(part),
					scale: scale === 'minor' ? 'minor' : 1,
					stated: true
				};
			// Between two units of its kind (1000, 60) nothing says what it counts in.
			return converts(factor, from, scope, this.#inputs) ? ONE : worked(part);
		}
		if (!isMeaning(a) || !isMeaning(b))
			return isMeaning(a) && op === '/' ? worked(a) : ONE;
		const scale = this.#product(node, a, b);
		const stated = a.stated || b.stated;
		// An amount times or by a plain number is an amount; a number by an amount isn't, nor are two amounts.
		const isAmount = op === '/' ? a.amount && !b.amount : a.amount !== b.amount;
		return {
			...(isAmount && worked(a.amount ? a : b)),
			scale,
			...(stated && { stated })
		};
	}

	/** Gives the scale of a product or a quotient of two fields, converting a side whose scale can't go into it. */
	#product(node: NodeOf<'binary'>, a: Meaning, b: Meaning): Scale {
		const divided = node.op === '/';
		const [x, y] = [a.scale, b.scale];
		if (divided && x === y) return 1;
		const to = (from: Scale, scale: Scale): Brought =>
			from === scale
				? {}
				: { scale: (c) => scaleAt(from, c) / scaleAt(scale, c) };
		// Two amounts divided are a ratio, which has no scale: `> 1` says the first is more.
		if (divided && a.amount && b.amount) {
			const met = finest([x, y]);
			this.brings.set(node, [to(x, met), to(y, met)]);
			return 1;
		}
		if (x !== 'minor' && y !== 'minor') return certain(divided ? x / y : x * y);
		// The scale of minor units differs by currency: the other side is made whole.
		const kept = divided || x === 'minor' ? x : y;
		this.brings.set(node, x === kept ? [{}, to(y, 1)] : [to(x, 1), {}]);
		return kept;
	}

	/** Works out what values mean together: added up, one of them picked by its size or by a condition, or compared. */
	#meet(
		node: Node,
		nodes: readonly Node[],
		scope: readonly string[],
		how: 'add' | 'pick' | 'choose' | 'compare'
	): Part {
		const parts = nodes.map((n) => this.at(n, scope));
		const known = parts.filter(isMeaning);
		if (!known.length)
			return parts.every((p) => p === 'nothing') ? 'nothing' : 'literal';
		const amount = known.find((p) => p.amount);
		/** Tells a number nothing says anything of, beside an amount. */
		const bare = (p: Part) => isMeaning(p) && !p.amount && !p.stated;
		const guessed = known.some((p) => p.amount && !p.stated && p.scale !== 1);
		/** Tells a number that counts as the file does beside an amount: where its scale is stated, a column without one stands for itself. */
		const follows = (p: Part) =>
			!!amount && bare(p) && (guessed || amount.scale === 1);
		if (how === 'add' && guessed)
			if (parts.some((p) => p === 'literal' || bare(p)))
				this.refused.set(
					node,
					parts.map((p) => (isMeaning(p) && p.amount ? 'money' : 'number'))
				);
		// Chosen by a condition, a bare number of the data stays what it is; the highest of two is of one kind.
		const apart = (p: Part) =>
			!!amount && bare(p) && (how === 'choose' || (p as Meaning).unit);
		const mixed = known.some((p) => p.mixed || apart(p)) && how !== 'compare';
		const joins = known.filter((p) => !follows(p));
		const scale = finest(joins.map((p) => p.scale));
		const like = amount?.as;
		const brings = parts.map((p): Brought => {
			if (isMeaning(p) && !follows(p))
				return p.scale === scale
					? {}
					: { scale: (c) => scaleAt(p.scale, c) / scaleAt(scale, c) };
			const adopts =
				like
				&& (how === 'pick' || how === 'choose' || p === 'nothing')
				&& how !== 'compare'
				&& !apart(p);
			return adopts ? { like } : {};
		});
		if (brings.some((b) => b.scale || b.like)) this.brings.set(node, brings);
		if (how === 'compare' && node.type === 'binary' && node.op !== '%')
			return ONE;
		const stated = known.some((p) => p.stated && p.scale !== 1) || undefined;
		const [first] = known;
		// Of one field, or of several called alike, it still is one of its values.
		const own =
			(how === 'pick' || how === 'choose')
			&& !amount
			&& known.every((p) => p.own && p.as?.name === first.as?.name);
		const unit = known.some((p) => p.unit) || undefined;
		return {
			scale,
			...(stated && { stated }),
			...(unit && { unit }),
			...(amount && { amount: true, ...(like && { as: like }) }),
			...(own && first.as && { own, as: first.as }),
			...(mixed && { mixed: true })
		};
	}
}

/** Gives what a value worked out from one like `m` means: an amount stays one, another value is no longer the field's. */
function worked(m: Meaning): Meaning {
	const out = { ...m };
	delete out.own;
	if (!m.amount) delete out.as;
	return out;
}

/** Orders the date styles from the least detail to the most: of two inputs' styles, the later wins. */
const DATE_DETAIL: readonly DateFormat[] = ['month', 'date', 'datetime', 'iso'];

/** Says what a part of a formula brings to an option of its look: the value it has, or why it has none. */
type Look<T> = { set: T } | 'unset' | 'literal' | 'lost' | 'nothing';
const isSet = <T>(p: Look<T>): p is { set: T } => typeof p === 'object';

const KEEPS_DECIMALS = new Set([...PICKS, 'amount']);
const KEEPS_STYLE = new Set([
	...['min', 'max', 'first', 'last', 'firstOf', 'date', 'addDays'],
	...['addMonths', 'startOfWeek', 'startOfMonth', 'startOfYear']
]);

/**
 * Gives the look a formula's column takes over from the columns it reads: their most decimals, or their most
 * detailed date style. `kind`: what the formula gives.
 */
export function lookOf(
	node: Node,
	kind: ResultKind,
	inputs: FormulaInputs
): FieldOptions {
	const dates = kind === 'day' || kind === 'moment';
	if (!dates && kind !== 'number' && kind !== 'money') return {};
	const option = dates ? 'dateFormat' : 'decimals';
	const keeps = dates ? KEEPS_STYLE : KEEPS_DECIMALS;
	type T = number | DateFormat;
	const detail = (v: T) => DATE_DETAIL.indexOf(v as DateFormat);
	const more = (a: T, b: T): Look<T> => {
		if (!dates) return { set: Math.max(a as number, b as number) };
		const most = Math.max(detail(a), detail(b));
		return detail(a) < 0 || detail(b) < 0 ? 'lost' : { set: DATE_DETAIL[most] };
	};
	// A written number has no digits of its own to keep; a column does, which may be more. A column without a style
	// shows its whole date: the other's stays only where it says more.
	const beside = (v: T, other: 'unset' | 'literal'): Look<T> => {
		if (!dates) return other === 'literal' ? { set: v } : 'lost';
		return detail(v) > detail(kind === 'day' ? 'date' : 'datetime')
			? { set: v }
			: 'unset';
	};
	const add = (a: Look<T>, b: Look<T>): Look<T> => {
		if (a === 'nothing') return b;
		if (b === 'nothing') return a;
		if (a === 'lost' || b === 'lost') return 'lost';
		if (isSet(a) && isSet(b)) return more(a.set, b.set);
		if (isSet(a)) return beside(a.set, b as 'unset' | 'literal');
		if (isSet(b)) return beside(b.set, a);
		return a === 'unset' ? a : b;
	};
	const all = (nodes: readonly Node[], scope: readonly string[]) =>
		nodes.reduce<Look<T>>((sum, n) => add(sum, at(n, scope)), 'nothing');
	const at = (n: Node, scope: readonly string[]): Look<T> => {
		const path = pathOf(n, scope);
		if (path?.length) {
			const [column, ...below] = path;
			// Among dates, a number or a span beside them says nothing of their style.
			if (dates && !below.length)
				if (['number', 'duration'].includes(inputs.kind(column)))
					return 'nothing';
			const value = inputs.options(column, ...below)?.[option];
			return value === undefined ? 'unset' : { set: value };
		}
		switch (n.type) {
			case 'number':
				return n.value === 0 ? 'nothing' : 'literal';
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
				if (!keeps.has(n.name)) return 'unset';
				return all(PICKING.has(n.name) ? n.args : n.args.slice(0, 1), scope);
			case 'unary':
				return n.op === '-' ? at(n.operand, scope) : 'nothing';
			case 'ternary':
				return add(at(n.then, scope), at(n.otherwise, scope));
			case 'binary': {
				const { op } = n;
				if (op === '%') return 'lost';
				if (op !== '+' && op !== '-' && op !== '*' && op !== '/')
					return 'nothing';
				const [a, b] = [at(n.left, scope), at(n.right, scope)];
				if (op === '+' || op === '-') return add(a, b);
				const [after, before] = [n.right, n.left].map(writtenNumber);
				if (
					a === 'lost'
					|| b === 'lost'
					|| (isSet(a) && isSet(b))
					|| (after !== undefined && converts(after, n.left, scope, inputs))
					|| (op === '*'
						&& before !== undefined
						&& converts(before, n.right, scope, inputs))
				)
					return 'lost';
				if (isSet(b)) return op === '*' ? b : 'lost';
				return isSet(a) ? a : 'unset';
			}
			default:
				return 'nothing';
		}
	};
	const found = at(node, []);
	// A day has no time of day to show.
	return isSet(found) && !(kind === 'day' && found.set === 'datetime')
		? { [option]: found.set }
		: {};
}
