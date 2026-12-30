// Works out what a formula's numbers mean, before any item runs: how much one of them stands for (its scale), which
// column it reads as, and the look it takes over. Where parts of different scales meet, it says how to bring one to
// the other's. The numbers themselves stay as the file counts them: a type describes a number and never changes it.
import type { FieldOptions } from '../aui-options';
import { certain } from '../values/multiplier';
import type { DateFormat } from '../values';
import {
	BY_COLUMN,
	factorOf,
	isUnsure,
	meeting,
	scaleAt,
	times,
	type Scale,
	type Scaled
} from './by-hand';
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

/** Says what a field's numbers stand for, as its options, its name and its items tell. */
export interface FieldMeaning extends Scaled {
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
	/** Says amounts of two scales met in it: nothing says in which of them a number written beside it counts. */
	scales?: true;
}

/** Says what a part is: a meaning; a number written in the formula; a 0 or no number at all, which fits everywhere. */
type MeantPart = Meaning | 'literal' | 'nothing';

/** Says how one of several values that meet joins the others. */
export interface Brought {
	/** Turns its number into the scale they meet in, for an amount in `currency`. */
	scale?: (currency: string | undefined) => number;
	/** Says a bare number is an amount like the others: in the currency this field has in the item. */
	like?: Named;
	/** Says a written number is an amount where what it is added to is one, in that one's currency. */
	beside?: true;
	/** Says only an amount with its currency is turned: what is written as text. */
	money?: true;
}

export interface MeaningPlan {
	result?: Meaning;
	/** Holds how the values that meet join, by the operator, call or list item where they do, in their order. */
	brings: ReadonlyMap<Node, readonly Brought[]>;
	/** Holds the sums of an amount in cents and a column nobody gave a unit, which are refused, with what each part is. */
	refused: ReadonlyMap<Node, readonly ('money' | 'number')[]>;
	/** Holds the columns that may be a count or an amount, as nothing says which: their options may. */
	plain: ReadonlySet<Node>;
	/** Holds the amounts a written number times such columns is added to, by the sum: what can be written per piece. */
	perPiece: ReadonlyMap<Node, PerPiece>;
	/** Holds the products that may be a share or a whole amount: their numbers have no currency. */
	unsure: ReadonlySet<Node>;
}

/** Takes `total_cents + 30 * qty` apart, for the message that says to write `(total_cents / qty + 30) * qty`. */
export interface PerPiece {
	amount: Node;
	/** Lists the written numbers of the product. */
	rate: Node[];
	/** Lists its columns. */
	count: Node[];
}

const isMeaning = (p: MeantPart): p is Meaning => typeof p === 'object';
const ONE: Meaning = { scale: 1 };

/** Lists the functions that give one of their values as it is. */
const PICKING = new Set(['min', 'max', 'firstOf', 'first', 'last']);
const COMPARING = new Set(['==', '!=', '<', '<=', '>', '>=']);
/** Lists the functions whose result means what their first value does. */
const KEEPS = new Set([...PICKS, ...ROUNDS]);

/** Finds the scale parts meet in: the finest, so one is multiplied and none loses digits. */
const finestScale = (scales: readonly Scale[]): Scale =>
	scales.find((s) => typeof s === 'string')
	?? Math.min(...(scales as number[]));

export function planMeaning(
	node: Node,
	inputs: FormulaInputs,
	scope: readonly string[] = []
): MeaningPlan {
	const walk = new MeaningWalk(inputs);
	const part = walk.at(node, scope);
	const result = isMeaning(part) && walk.sure(node, part);
	return {
		brings: walk.brings,
		refused: walk.refused,
		unsure: walk.unsure,
		plain: walk.plain,
		perPiece: walk.perPiece,
		...(result && { result })
	};
}

class MeaningWalk {
	readonly brings = new Map<Node, readonly Brought[]>();
	readonly refused = new Map<Node, readonly ('money' | 'number')[]>();
	readonly unsure = new Set<Node>();
	readonly plain = new Set<Node>();
	readonly perPiece = new Map<Node, PerPiece>();
	readonly #inputs: FormulaInputs;

	constructor(inputs: FormulaInputs) {
		this.#inputs = inputs;
	}

	/** Gives what a part means to what takes it, beside amounts in `others`: where that isn't sure, its number alone. */
	sure(node: Node, part: Meaning, others: readonly Scale[] = []): Meaning {
		const met = meeting(part, others);
		if (!isUnsure(met)) return met;
		this.unsure.add(node);
		return { ...ONE, stated: true };
	}

	at(node: Node, scope: readonly string[]): MeantPart {
		const path = pathOf(node, scope);
		if (path) {
			conditionsAlong(node, scope, (n, s) => this.at(n, s));
			if (!path.length) return ONE;
			const found = this.#field(path);
			const { scale, amount, by, moments } = found;
			const isNumber =
				path.length > 1 || this.#inputs.kind(path[0]) === 'number';
			if (isNumber && scale === 1 && !amount && !by && !moments)
				this.plain.add(node);
			return found;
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

	#call(node: NodeOf<'call'>, scope: readonly string[]): MeantPart {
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
		// What keeps a number's meaning keeps its factors, for the next step to finish: `round(total_cents / 10) / 10`.
		if (!KEEPS.has(name))
			args.forEach((n, i) => {
				const p = parts[i];
				if (isMeaning(p)) parts[i] = this.sure(n, p);
			});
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

	#binary(node: NodeOf<'binary'>, scope: readonly string[]): MeantPart {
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

	/** Works out a product or a quotient: the scale each side brings, and what the numbers written in it do to that. */
	#scaled(node: NodeOf<'binary'>, scope: readonly string[]): MeantPart {
		const { op, left, right } = node;
		const [a, b] = [this.at(left, scope), this.at(right, scope)];
		const divided = op === '/';
		// By a written 0 nothing is left to scale.
		const by = writtenNumber(right);
		if (isMeaning(a) && by !== undefined)
			return by ? worked(times(a, factorOf(by, divided))) : ONE;
		const first = divided ? undefined : writtenNumber(left);
		if (isMeaning(b) && first) return worked(times(b, factorOf(first, false)));
		if (!isMeaning(a) || !isMeaning(b)) return isMeaning(a) ? a : ONE;
		// Beside a plain number, only the factors written on that one count: `total_cents / (100 * qty)`.
		const plain = (m: Meaning) =>
			m.scale === 1 && !m.amount && m.made === undefined;
		if (plain(b) && divided)
			return worked(
				times(times(a, BY_COLUMN), b.by && factorOf(b.by.all, true))
			);
		if (plain(b)) return worked(times(a, b.by));
		if (plain(a) && !divided) return worked(times(b, a.by));
		return this.#product(node, a, b);
	}

	/** Works out a product or a quotient of two fields that each have a scale, converting one that can't go into it. */
	#product(node: NodeOf<'binary'>, left: Meaning, right: Meaning): Meaning {
		const divided = node.op === '/';
		const a = this.sure(node.left, left, [right.scale]);
		const b = this.sure(node.right, right, [a.scale]);
		const [x, y] = [a.scale, b.scale];
		const stated = (a.stated || b.stated) && { stated: true as const };
		// An amount times or by a plain number is an amount; a number by an amount isn't, nor are two amounts.
		const isAmount = divided ? a.amount && !b.amount : a.amount !== b.amount;
		const giving = (scale: Scale): Meaning => ({
			...(isAmount && worked(a.amount ? a : b)),
			scale,
			...stated
		});
		// Two amounts divided are a ratio, which has no scale: `> 1` says the first is more.
		if (divided && (x === y || (a.amount && b.amount))) {
			const met = finestScale([x, y]);
			if (x !== y) this.brings.set(node, [to(x, met), to(y, met)]);
			return giving(1);
		}
		if (typeof x === 'number' && typeof y === 'number')
			return giving(certain(divided ? x / y : x * y));
		// The scale of minor units differs by currency: the other side is made whole.
		const kept = divided || typeof x === 'string' ? x : y;
		this.brings.set(node, x === kept ? [{}, to(y, 1)] : [to(x, 1), {}]);
		return giving(kept);
	}

	/**
	 * Notes a sum of an amount and a written number times plain columns. Only where the amount can be divided first and
	 * stays in its scale: one with written factors left (`total_cents * 21 / 100`) would lose it.
	 */
	#notePerPiece(
		node: Node,
		nodes: readonly Node[],
		parts: readonly MeantPart[]
	) {
		const i = parts.findIndex((p) => isMeaning(p) && p.amount);
		const amount = parts[i] as Meaning;
		if (amount.by || amount.scales || amount.mixed) return;
		const rate: Node[] = [];
		const count: Node[] = [];
		const take = (n: Node): boolean => {
			if (writtenNumber(n) !== undefined) return rate.push(n) > 0;
			if (this.plain.has(n)) return count.push(n) > 0;
			return (
				n.type === 'binary' && n.op === '*' && take(n.left) && take(n.right)
			);
		};
		if (take(nodes[1 - i]) && rate.length && count.length)
			this.perPiece.set(node, { amount: nodes[i], rate, count });
	}

	/** Works out what values mean together: added up, one of them picked by its size or by a condition, or compared. */
	#meet(
		node: Node,
		nodes: readonly Node[],
		scope: readonly string[],
		how: 'add' | 'pick' | 'choose' | 'compare'
	): MeantPart {
		const each = nodes.map((n) => this.at(n, scope));
		const met = each.filter(isMeaning).map((p) => p.scale);
		const parts = each.map((p, i) =>
			isMeaning(p) ? this.sure(nodes[i], p, met) : p
		);
		const known = parts.filter(isMeaning);
		if (!known.length)
			return parts.every((p) => p === 'nothing') ? 'nothing' : 'literal';
		const amount = known.find((p) => p.amount);
		/** Tells a number nothing says anything of, beside an amount. */
		const bare = (p: MeantPart) => isMeaning(p) && !p.amount && !p.stated;
		const guessed = known.some((p) => p.amount && !p.stated && p.scale !== 1);
		/** Tells a number that counts as the file does beside an amount: where its scale is stated, a column without one stands for itself. */
		const follows = (p: MeantPart) =>
			!!amount && bare(p) && (guessed || amount.scale === 1);
		const amounts = known.filter((p) => p.amount);
		const scales =
			amounts.some((p) => p.scales || p.scale !== amounts[0].scale)
			|| undefined;
		const literal = parts.includes('literal');
		if (how === 'add' && nodes.length === 2 && amounts.length === 1)
			this.#notePerPiece(node, nodes, parts);
		if (how === 'add' && ((guessed && parts.some(bare)) || (scales && literal)))
			this.refused.set(
				node,
				parts.map((p) => (isMeaning(p) && p.amount ? 'money' : 'number'))
			);
		// Chosen by a condition, a bare number of the data stays what it is; the highest of two is of one kind.
		const apart = (p: MeantPart) =>
			!!amount && bare(p) && (how === 'choose' || (p as Meaning).unit);
		const mixed = known.some((p) => p.mixed || apart(p)) && how !== 'compare';
		const joins = known.filter((p) => !follows(p));
		const scale = finestScale(joins.map((p) => p.scale));
		const like = amount?.as;
		const brings = parts.map((p, i): Brought => {
			// Scaled by hand, it sheds the noise of the double too: 19.99 * 100 is 1999.
			if (isMeaning(p) && !follows(p)) return to(p.scale, scale, p !== each[i]);
			// A written number counts as the file does. Added to an amount, it is one of the same currency.
			if (how === 'add') return isMeaning(p) || scales ? {} : { beside: true };
			const adopts = like && how !== 'compare' && !apart(p);
			return adopts ? { like } : {};
		});
		if (brings.some((b) => b.scale || b.like || b.beside))
			this.brings.set(node, brings);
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
		// `100 - tax_percent` still counts hundredths, as `(price - fee) * 100` would.
		const { by } = first;
		const alike = known.every(
			(p) => p.by && by && p.by.all === by.all && p.by.tens === by.tens
		);
		return {
			scale,
			...(alike && { by }),
			...(stated && { stated }),
			...(unit && { unit }),
			...(amount && { amount: true, ...(like && { as: like }) }),
			...(own && first.as && { own, as: first.as }),
			...(mixed && { mixed: true }),
			...(scales && { scales })
		};
	}
}

/** Says how a number in the scale `from` is brought to `scale`. */
const to = (from: Scale, scale: Scale, byHand = false): Brought =>
	from === scale && !byHand
		? {}
		: { scale: (c) => scaleAt(from, c) / scaleAt(scale, c) };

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
