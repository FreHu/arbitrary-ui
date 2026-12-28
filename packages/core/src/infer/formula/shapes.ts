// Works out what a formula's names and parts hold: a column's kind from its values, nested records
// and lists included, and a part's from the parts it's made of. Completion offers fields and
// functions by it; the checker will warn by it. A guess, never a refusal: `any` where values differ.
import { isEmpty, isPlainObject } from '../guards';
import type { Row } from '../shape';
import { isoMoment } from '../values/dates';
import { moneyOf } from '../values/money';
import {
	accepts,
	formulaFunction,
	takesList,
	type ScalarKind
} from './functions';
import { writtenNumber } from './paths';
import type { Node } from './syntax';
import { DateReading, kindOf, Money, Reading, textIn } from './values';

export type Shape =
	/** `written`: cells that show an amount and hold it as text, for functions of text to read too. */
	/**
	 * `counts`: cells that show a date and hold a number, which they are beside other numbers; `digits` where they
	 * write it as digits (20240402), so one less another is a length of time.
	 */
	| { kind: ScalarKind; written?: true; counts?: true | 'digits' }
	| { kind: 'list'; of: Shape }
	| { kind: 'record'; fields: ReadonlyMap<string, Shape> };

export type RecordShape = Extract<Shape, { kind: 'record' }>;

/** Holds how many filled values a shape is guessed from, at each level. */
const SAMPLE = 200;
/** Holds how deep nested records and lists are followed. */
const DEPTH = 4;
/** Holds how many fields a record keeps, so a map of thousands of keys doesn't become thousands of fields. */
const FIELDS = 200;

const ANY: Shape = { kind: 'any' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Guesses what one value holds, without looking inside records and lists. */
function scalarKind(v: unknown): ScalarKind | 'list' | 'record' {
	if (typeof v === 'boolean') return 'boolean';
	if (typeof v === 'number' || typeof v === 'bigint') return 'number';
	if (typeof v === 'string') {
		// A day has ten characters, a digit first: most texts are told by that.
		const first = v.charCodeAt(0);
		if (v.length < 10 || first < 43 || first > 57 || isoMoment(v) === undefined)
			return 'text';
		return DAY.test(v) ? 'day' : 'moment';
	}
	if (Array.isArray(v)) return 'list';
	if (v instanceof Reading || v instanceof Money)
		return kindOf(v) as ScalarKind;
	if (isPlainObject(v)) return moneyOf(v) ? 'money' : 'record';
	return 'any';
}

/** Guesses the shape the values share: `any` where they differ, empty values skipped. */
export function shapeOfValues(values: Iterable<unknown>, depth = DEPTH): Shape {
	let kind: ReturnType<typeof scalarKind> | undefined;
	let written = false;
	let counts: true | 'digits' | undefined;
	const items: unknown[] = [];
	const fields = new Map<string, unknown[]>();
	let seen = 0;
	for (const v of values) {
		if (isEmpty(v)) continue;
		const k = scalarKind(v);
		written ||= textIn(v) !== undefined && v instanceof Reading;
		if (v instanceof DateReading && v.counts)
			counts ??= v.way === 'digits' || v.per ? 'digits' : true;
		if (kind === undefined) kind = k;
		else if (k !== kind) return ANY;
		if (k === 'list')
			for (const x of v as unknown[]) {
				if (items.length >= SAMPLE) break;
				items.push(x);
			}
		else if (k === 'record')
			for (const [f, x] of Object.entries(v as Record<string, unknown>)) {
				const list = fields.get(f) ?? (fields.size < FIELDS ? [] : undefined);
				if (!list) continue;
				list.push(x);
				fields.set(f, list);
			}
		if (++seen >= SAMPLE) break;
	}
	if (kind === undefined) return ANY;
	if (kind === 'list')
		return {
			kind: 'list',
			of: depth > 0 ? shapeOfValues(items, depth - 1) : ANY
		};
	if (kind === 'record')
		return {
			kind: 'record',
			fields: new Map(
				depth > 0
					? [...fields].map(([f, xs]) => [f, shapeOfValues(xs, depth - 1)])
					: []
			)
		};
	return { kind, ...(written && { written }), ...(counts && { counts }) };
}

/** Guesses the shape of a table's items: a record of its columns. */
export function tableShape(
	rows: readonly Row[],
	columns: readonly string[]
): RecordShape {
	return {
		kind: 'record',
		fields: new Map(columns.map((c) => [c, shapeOfValues(cellsOf(rows, c))]))
	};
}

function* cellsOf(rows: readonly Row[], column: string) {
	for (const r of rows) yield r.cells[column];
}

/** Says what names mean where a part stands: the item a bracket is about, and the table's item, `row`. */
export interface Scope {
	item: Shape;
	row: Shape;
}

/** Gives a list's item shape, or `any` for something that isn't a list. */
export const itemOf = (s: Shape): Shape => (s.kind === 'list' ? s.of : ANY);

/** Gives the shape of what brackets go through: a list's item, or what a record's values share. */
export function itemsOf(s: Shape): Shape {
	if (s.kind !== 'record') return itemOf(s);
	return (
		[...s.fields.values()].reduce<Shape | undefined>(
			(shared, v) => (shared ? sharedShape(shared, v) : v),
			undefined
		) ?? ANY
	);
}

/** Finds what two shapes share: records keep every field either has, other kinds must match. */
function sharedShape(a: Shape, b: Shape): Shape {
	if (a.kind === 'record' && b.kind === 'record')
		return { kind: 'record', fields: new Map([...b.fields, ...a.fields]) };
	if (a.kind === 'list' && b.kind === 'list') return a;
	return a.kind === b.kind ? a : ANY;
}

/** Finds a field of a record; `any` where the record doesn't have it or isn't one. */
export const fieldOf = (s: Shape, name: string): Shape =>
	s.kind === 'record' ? (s.fields.get(name) ?? ANY) : ANY;

/**
 * Works out what a part holds. A field or a function made for one value, after a list, reads each
 * item and so holds a list; a function made for lists takes the list whole.
 */
export function shapeOf(node: Node, scope: Scope): Shape {
	switch (node.type) {
		case 'number':
			return { kind: 'number' };
		case 'duration':
			return { kind: 'duration' };
		case 'text':
			return { kind: 'text' };
		case 'boolean':
			return { kind: 'boolean' };
		case 'list':
			return {
				kind: 'list',
				of: node.items[0] ? shapeOf(node.items[0], scope) : ANY
			};
		case 'self':
			return scope.item;
		case 'name':
			if (node.name === 'row' && !node.quoted) return scope.row;
			return fieldOf(scope.item, node.name);
		case 'field': {
			const object = shapeOf(node.object, scope);
			return mapped(object, (s) => fieldOf(s, node.name));
		}
		case 'every':
		case 'where': {
			const object = shapeOf(node.object, scope);
			return object.kind === 'record'
				? { kind: 'list', of: itemsOf(object) }
				: object;
		}
		case 'index':
			return itemOf(shapeOf(node.object, scope));
		case 'each': {
			const object = shapeOf(node.object, scope);
			return {
				kind: 'list',
				of: shapeOf(node.body, { ...scope, item: itemsOf(object) })
			};
		}
		case 'call':
			return callShape(node, scope);
		case 'unary':
			return node.op === '!'
				? { kind: 'boolean' }
				: shapeOf(node.operand, scope);
		case 'binary':
			return binaryShape(node.op, node.left, node.right, scope);
		case 'ternary': {
			const [then, otherwise] = [node.then, node.otherwise].map((n) =>
				shapeOf(n, scope)
			);
			// A number written beside an amount is one (MeaningPlan).
			return writtenNumber(node.then) !== undefined
				&& otherwise.kind === 'money'
				? otherwise
				: then;
		}
		default:
			return ANY;
	}
}

/** Applies a step to each item of a list, or to the value itself when it isn't one. */
const mapped = (s: Shape, step: (s: Shape) => Shape): Shape =>
	s.kind === 'list' ? { kind: 'list', of: step(s.of) } : step(s);

function callShape(node: Extract<Node, { type: 'call' }>, scope: Scope): Shape {
	const f = formulaFunction(node.name);
	if (!f) return ANY;
	const first = node.args[0] ? shapeOf(node.args[0], scope) : ANY;
	const list = takesList(f) && (first.kind === 'list' || f.takes.length === 1);
	const gives = (given: Shape): Shape => {
		if (f.gives === 'same')
			return holdsNumber(given) && accepts(f, 'number') && !accepts(f, 'day')
				? { kind: 'number' }
				: given;
		if (f.gives === 'item') return itemOf(given);
		if (f.gives === 'texts') return { kind: 'list', of: { kind: 'text' } };
		return { kind: f.gives };
	};
	if (list) return gives(first);
	if (f.gives === 'item') return first.kind === 'list' ? itemOf(first) : first;
	return mapped(first, gives);
}

function binaryShape(op: string, left: Node, right: Node, scope: Scope): Shape {
	if (['==', '!=', '<', '<=', '>', '>=', 'in', '&&', '||'].includes(op))
		return { kind: 'boolean' };
	const [l, r] = besides(shapeOf(left, scope), shapeOf(right, scope), op);
	if (op === '-' && isDate(l) && isDate(r)) return { kind: 'duration' };
	if ((op === '+' || op === '-') && isDate(l)) return l;
	if (l.kind === 'money' || r.kind === 'money') return { kind: 'money' };
	if (op === '+' && l.kind === 'text') return l;
	if (l.kind === 'duration' || r.kind === 'duration')
		return { kind: 'duration' };
	return l.kind === 'any' ? r : l;
}

/** Tells whether cells show a date and hold a number. */
export const holdsNumber = (s: Shape) => 'counts' in s && !!s.counts;

/** Gives what two parts are beside each other: a number that shows as a date is one only beside a date or a length. */
function besides(l: Shape, r: Shape, op: string): [Shape, Shape] {
	const asOne = (s: Shape, other: Shape): Shape => {
		const dated =
			(op === '+' || op === '-')
			&& (other.kind === 'duration'
				|| (isDate(other)
					&& (!holdsNumber(other)
						|| (op === '-'
							&& [s, other].some(
								(d) => 'counts' in d && d.counts === 'digits'
							)))));
		return holdsNumber(s) && !dated ? { kind: 'number' } : s;
	};
	return [asOne(l, r), asOne(r, l)];
}

const isDate = (s: Shape) => s.kind === 'day' || s.kind === 'moment';

/**
 * Tells whether a part marks its list with `[ ]` or `.( )`, so a field or a function made for one value
 * after it reads each item: `lines[].sku`, `lines[].sku.lower()`.
 */
export function marksMany(node: Node): boolean {
	if (node.type === 'every' || node.type === 'where' || node.type === 'each')
		return true;
	if (node.type === 'field') return marksMany(node.object);
	if (node.type === 'call' && node.args[0]) {
		const f = formulaFunction(node.name);
		return !!f && !takesList(f) && marksMany(node.args[0]);
	}
	return false;
}
