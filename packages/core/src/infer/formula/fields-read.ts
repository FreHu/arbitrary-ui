// Finds the fields a formula reads that nothing in the data has: a column of its table, a field of a list's
// items, one in a list's condition. Every place that runs a formula says them from here.
import { unknownNames, type UnknownName } from '../closest-name';
import { EACH, isEmpty, isPlainObject } from '../guards';
import type { Row } from '../shape';
import { itemScope, pathOf } from './paths';
import { childrenOf, parseFormula, type Node } from './syntax';

/** Stands for the table's item at the start of a path, so a path from it is told from one through `row`. */
const ITEM = '@';

/** Caps how many objects give the names a field is compared with for a suggestion. */
const NAMED_BY = 200;

/** Lists the paths of the fields a formula names, from the table's item. */
function pathsRead(node: Node): string[][] {
	const out: string[][] = [];
	const visit = (n: Node, scope: readonly string[]) => {
		if (n.type === 'name' || n.type === 'field') {
			const path = pathOf(n, scope);
			if (path?.length) out.push(path[0] === ITEM ? path.slice(1) : path);
		}
		if (n.type === 'where' || n.type === 'each') {
			visit(n.object, scope);
			// What a function gives has no place in the data to look at.
			if (!pathOf(n.object, scope)) return;
			if (n.type === 'each') visit(n.body, itemScope(n, scope));
			else visit(n.condition, pathOf(n, scope)!);
			return;
		}
		for (const c of childrenOf(n)) visit(c, scope);
	};
	visit(node, [ITEM]);
	return out;
}

/** Lists the names a formula asks for with `has(item, 'name')`: it means to run where nothing has them. */
function namesAsked(node: Node): string[] {
	const [, name] = node.type === 'call' && node.name === 'has' ? node.args : [];
	return [
		...(name?.type === 'text' ? [name.value] : []),
		...childrenOf(node).flatMap(namesAsked)
	];
}

/**
 * Calls `visit` on every value at `path` in `v`, going through lists, and through an object's values where the
 * path has EACH, until it returns true.
 */
function someAt(
	v: unknown,
	path: readonly string[],
	at: number,
	visit: (v: unknown) => boolean
): boolean {
	if (Array.isArray(v)) {
		const next = path[at] === EACH ? at + 1 : at;
		for (const x of v) if (someAt(x, path, next, visit)) return true;
		return false;
	}
	if (at === path.length) return visit(v);
	if (!isPlainObject(v)) return false;
	if (path[at] !== EACH) return someAt(v[path[at]], path, at + 1, visit);
	return Object.values(v).some((x) => someAt(x, path, at + 1, visit));
}

/**
 * Finds the names of the fields beside the one at `path` where no item has it; undefined where one does, or
 * where nothing could hold it (an empty list). Stops at the first item that has it.
 */
function fieldsWithout(
	items: Iterable<unknown>,
	path: readonly string[]
): Set<string> | undefined {
	const name = path.at(-1)!;
	const holder = path.slice(0, -1);
	const names = new Set<string>();
	let met = 0;
	const has = (v: unknown) => {
		if (isEmpty(v)) return false;
		met++;
		if (!isPlainObject(v)) return false;
		if (Object.hasOwn(v, name)) return true;
		if (met <= NAMED_BY) for (const k of Object.keys(v)) names.add(k);
		return false;
	};
	for (const item of items) if (someAt(item, holder, 0, has)) return undefined;
	return met ? names : undefined;
}

/** Writes a path as a formula does: `lines[].price`. */
const written = (path: readonly string[]) =>
	path.reduce((text, k) => {
		if (k === EACH) return `${text || ITEM}[]`;
		return text ? `${text}.${k}` : k;
	}, '');

/** Gives a table's items as unknownFields goes through them, none copied. */
export const itemsIn = (rows: readonly Row[]): Iterable<unknown> => ({
	*[Symbol.iterator]() {
		for (const r of rows) yield r.cells;
	}
});

/** Gives the field at `path`, with the closest one beside it, where none of `items` has it; else nothing. */
export function unknownAt(
	items: Iterable<unknown>,
	path: readonly string[]
): UnknownName[] {
	const names = fieldsWithout(items, path);
	if (!names) return [];
	const name = written(path);
	return unknownNames([path.at(-1)!], names).map(({ suggestion }) =>
		suggestion === undefined
			? { name }
			: { name, suggestion: written([...path.slice(0, -1), suggestion]) }
	);
}

/**
 * Lists the fields `formula` reads that none of `items` has, each with the closest one: a top-level name that
 * isn't among `known`, and a field inside a list or an object that nothing there has. A list with no item says
 * nothing, and so does a formula with a mistake. A field the formula asks for with `has()` is left alone.
 */
export function unknownFields(
	formula: string,
	items: Iterable<unknown>,
	known: ReadonlySet<string>
): UnknownName[] {
	const { node, problems } = parseFormula(formula);
	if (problems.length) return [];
	const asked = new Set(namesAsked(node));
	const paths = new Map(pathsRead(node).map((p) => [p.join('\u0000'), p]));
	return [...paths.values()].flatMap((path) => {
		const last = path.at(-1)!;
		if (last === EACH || asked.has(last)) return [];
		if (path.length === 1) return unknownNames([last], known);
		return unknownAt(items, path);
	});
}
