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
