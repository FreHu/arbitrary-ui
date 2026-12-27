// Reads where a formula's parts take their values from: the field a part names, below the lists it
// goes through, and the numbers written in the formula itself.
import { EACH } from '../guards';
import type { Node } from './syntax';

/** Gives where a part that names a field reads it, below `scope`; undefined for any other part. */
export function pathOf(
	node: Node,
	scope: readonly string[]
): string[] | undefined {
	switch (node.type) {
		case 'name':
			// `row` is the table's item, wherever it is written.
			return node.name === 'row' && !node.quoted ? [] : [...scope, node.name];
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

/** Gives the scope of what an `each` works out for every item of its list. */
export function itemScope(
	node: Extract<Node, { type: 'each' }>,
	scope: readonly string[]
) {
	const list = pathOf(node.object, scope) ?? [...scope];
	return list.at(-1) === EACH ? list : [...list, EACH];
}

/** Lists the parts a part's value comes from, each with its scope: a condition is none. */
export function sources(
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
export function fieldsIn(node: Node, scope: readonly string[]): string[][] {
	const path = pathOf(node, scope);
	return path?.length
		? [path]
		: sources(node, scope).flatMap(([n, s]) => fieldsIn(n, s));
}

/** Gives the number a part made of written numbers alone comes to. */
export function writtenNumber(node: Node): number | undefined {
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

/** Lists the functions that give one of their values as it is. */
const PICKING = new Set(['min', 'max', 'firstOf', 'first', 'last']);

/** Lists the values written out that a call picks from: its list's items, or its own; undefined for any other part. */
export function pickedParts(node: Node): Node[] | undefined {
	if (node.type === 'ternary') return [node.then, node.otherwise];
	if (node.type !== 'call' || !PICKING.has(node.name)) return undefined;
	const [first] = node.args;
	if (node.args.length !== 1) return node.args;
	return first.type === 'list' ? first.items : undefined;
}

/** Tells whether a part gives a number written in the formula, whichever it picks: `big ? 1000 : 500`. */
export function givesWritten(node: Node): boolean {
	if (writtenNumber(node) !== undefined) return true;
	const parts = pickedParts(node);
	return !!parts?.length && parts.every(givesWritten);
}

/** Lists what a part may give, whichever it picks: the `amount` and the 0 of `paid ? amount : 0`. */
export const alternatives = (node: Node): Node[] =>
	pickedParts(node)?.flatMap(alternatives) ?? [node];

/** Says how a number counts the hundredths of percentages written as text. */
export interface Percents {
	/** Lists the parts of the formula that read the percentages. */
	fields: Node[];
	/**
	 * Says what makes the number a share: divided by 100 as a `whole` (`100 - tax`), or each percentage in its
	 * `parts` (`1 - tax`). `unsure` where nothing says what else was added.
	 */
	form: 'whole' | 'parts' | 'unsure';
}

/** Describes a product: the factors multiplied and divided by, however they are bracketed. */
export interface Chain {
	percents: Percents[];
	/** Counts its percentages, those divided by taken off. */
	net: number;
	/** Counts the factors above the line that are no percentage and no written number. */
	others: number;
	/** Counts how often it is divided by 100, or multiplied by it, in written numbers. */
	down: number;
	up: number;
}

/** Counts how many times 100 goes into a written number whole: once into 1200. */
export function hundredsIn(n: number): number {
	let count = 0;
	for (let rest = Math.abs(n); rest >= 100 && rest % 100 === 0; rest /= 100)
		count++;
	return count;
}

/** Counts how many times a written number divides by 100: once for 0.01. */
export const hundredsUnder = (n: number): number =>
	n && Math.abs(n) < 1 ? hundredsIn(Math.round(1 / n)) : 0;

/** Sorts out the factors of a product. */
export function chainOf(
	node: Node,
	percentsIn: (n: Node) => Percents | undefined
): Chain {
	const chain: Chain = { percents: [], net: 0, others: 0, down: 0, up: 0 };
	const walk = (n: Node, above: boolean) => {
		if (n.type === 'binary' && (n.op === '*' || n.op === '/')) {
			walk(n.left, above);
			walk(n.right, n.op === '*' ? above : !above);
			return;
		}
		const written = writtenNumber(n);
		if (written !== undefined) {
			const large = hundredsIn(written);
			const small = hundredsUnder(written);
			chain.down += above ? small : large;
			chain.up += above ? large : small;
			return;
		}
		const percents = percentsIn(n);
		if (percents) {
			chain.percents.push(percents);
			chain.net += above ? 1 : -1;
		} else if (above) chain.others++;
	};
	walk(node, true);
	return chain;
}
