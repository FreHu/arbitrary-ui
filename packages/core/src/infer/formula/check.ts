// Finds what would go wrong in a formula, before it runs, from what the table's fields hold: a name
// no field has, a function written as Excel writes it, a field of a list without `[ ]`, a condition
// that isn't true or false, text joined to a number, a moment against a day, a text that matches a
// value only in case. Each note has its place, and the change that fixes it where one is clear.
// Notes guide; they never stop a formula from running (`compile.ts` refuses what can't run).
import { closestName } from '../closest-name';
import { fold } from '../fold';
import { compileFormula } from './compile';
import { formulaFunction, FUNCTIONS } from './functions';
import { nameInFormula } from './names';
import {
	holdsNumber,
	itemsOf,
	marksMany,
	shapeOf,
	type RecordShape,
	type Scope,
	type Shape
} from './shapes';
import { readsTwoWays } from './values';
import {
	childrenOf,
	parseFormula,
	type Node,
	type NodeOf,
	type TextFix
} from './syntax';

export type NoteCode =
	| 'unknown_field'
	| 'unknown_function'
	| 'excel_function'
	| 'list_needs_brackets'
	| 'not_a_condition'
	| 'join_text'
	| 'moment_and_day'
	| 'case_only'
	| 'wrong_kinds'
	| 'arity'
	| 'all_needs_condition'
	| 'since_inside'
	| 'pattern_not_written'
	| 'unsafe_pattern';

export interface FormulaNote {
	code: NoteCode;
	start: number;
	end: number;
	/** Holds what the message names: the field, the suggestion, the kinds met, the value as written. */
	detail: Record<string, string>;
	/** Holds the change that fixes it, where one is clear. */
	fix?: TextFix;
}

export interface CheckOptions {
	/** Counts each value of a field of the table's item, as written, for the note on a text that differs only in case. */
	valuesOf?: (field: string) => ReadonlyMap<unknown, number> | undefined;
}

/** Gives what Excel users write for a function of ours, or the operator to write instead. */
const EXCEL: Record<string, string> = {
	IF: '? :',
	AND: '&&',
	OR: '||',
	NOT: '!',
	LEN: 'length',
	CONCAT: '+',
	CONCATENATE: '+',
	AVERAGE: 'avg',
	TODAY: 'today',
	NOW: 'now',
	ISBLANK: '== null',
	COALESCE: 'firstOf',
	IFNULL: 'firstOf'
};

/** Lists what would go wrong in a formula, in the order written; nothing for a mistake in its text, which the parser reports. */
export function checkFormula(
	text: string,
	row: RecordShape,
	options: CheckOptions = {}
): FormulaNote[] {
	const { node, problems } = parseFormula(text);
	if (problems.length) return [];
	const notes: FormulaNote[] = [];
	new Checker(text, notes, options).visit(node, { item: row, row }, true);
	const compiled = compileFormula(text);
	if (
		'error' in compiled
		&& compiled.error.code !== 'unknown_function'
		&& compiled.error.code !== 'syntax'
	) {
		const e = compiled.error;
		notes.push({
			code: e.code as NoteCode,
			start: e.start,
			end: e.end,
			detail: e.name ? { name: e.name } : {}
		});
	}
	return notes.sort((a, b) => a.start - b.start);
}

const isScalar = (s: Shape) =>
	s.kind !== 'list' && s.kind !== 'record' && s.kind !== 'any';
const isDate = (s: Shape) => s.kind === 'day' || s.kind === 'moment';
const isWritten = (s: Shape) => 'written' in s && !!s.written;
const at = (n: Node) => ({ start: n.start, end: n.end });

class Checker {
	readonly #text: string;
	readonly #notes: FormulaNote[];
	readonly #options: CheckOptions;

	constructor(text: string, notes: FormulaNote[], options: CheckOptions) {
		this.#text = text;
		this.#notes = notes;
		this.#options = options;
	}

	#note(note: FormulaNote) {
		this.#notes.push(note);
	}

	visit(node: Node, scope: Scope, top: boolean) {
		switch (node.type) {
			case 'name':
				this.#name(node, scope);
				return;
			case 'field':
				this.visit(node.object, scope, top);
				this.#field(node, scope);
				return;
			case 'where':
			case 'each': {
				this.visit(node.object, scope, top);
				const inner = { ...scope, item: itemsOf(shapeOf(node.object, scope)) };
				const body = node.type === 'where' ? node.condition : node.body;
				this.visit(body, inner, false);
				if (node.type === 'where') this.#condition(body, inner);
				return;
			}
			case 'call':
				this.#call(node, scope, top);
				return;
			case 'unary':
				this.visit(node.operand, scope, top);
				if (node.op === '!') this.#condition(node.operand, scope);
				return;
			case 'binary':
				this.visit(node.left, scope, top);
				this.visit(node.right, scope, top);
				this.#binary(node, scope, top);
				return;
			case 'ternary':
				for (const c of childrenOf(node)) this.visit(c, scope, top);
				this.#condition(node.test, scope);
				return;
			default:
				for (const c of childrenOf(node)) this.visit(c, scope, top);
		}
	}

	/** Notes a name the item has no field of, with the closest field's name as the fix. */
	#name(node: NodeOf<'name'>, scope: Scope) {
		if (node.name === 'row' && !node.quoted) return;
		this.#known(node.name, scope.item, at(node));
	}

	#known(name: string, s: Shape, place: { start: number; end: number }) {
		if (s.kind !== 'record' || s.fields.has(name)) return;
		const suggestion = closestName(name, s.fields.keys());
		this.#note({
			code: 'unknown_field',
			...place,
			detail: suggestion ? { name, suggestion } : { name },
			fix: suggestion
				? { ...place, insert: nameInFormula(suggestion) }
				: undefined
		});
	}

	/** Notes a field read off a list without `[ ]`, and a field the item doesn't have. */
	#field(node: NodeOf<'field'>, scope: Scope) {
		const object = shapeOf(node.object, scope);
		if (object.kind === 'list' && !marksMany(node.object)) {
			const dot = node.nameStart - 1;
			this.#note({
				code: 'list_needs_brackets',
				start: node.object.start,
				end: node.end,
				detail: { name: node.name },
				fix: { start: dot, end: dot, insert: '[]' }
			});
			return;
		}
		const owner = object.kind === 'list' ? object.of : object;
		this.#known(node.name, owner, {
			start: node.nameStart,
			end: node.end
		});
	}

	/** Notes a function we don't have: the same in lowercase, an Excel name, or a near spelling. */
	#call(node: NodeOf<'call'>, scope: Scope, top: boolean) {
		for (const a of node.args) this.visit(a, scope, top);
		if (formulaFunction(node.name)) return;
		const place = { start: node.nameStart, end: node.nameEnd };
		const lower = formulaFunction(node.name.toLowerCase());
		const excel = EXCEL[node.name.toUpperCase()];
		if (lower || (excel && formulaFunction(excel))) {
			const write = lower?.name ?? excel;
			this.#note({
				code: 'unknown_function',
				...place,
				detail: { name: node.name, suggestion: write },
				fix: { ...place, insert: write }
			});
			return;
		}
		if (excel) {
			this.#note({
				code: 'excel_function',
				...place,
				detail: { name: node.name, write: excel }
			});
			return;
		}
		const suggestion = closestName(
			node.name,
			FUNCTIONS.map((f) => f.name)
		);
		this.#note({
			code: 'unknown_function',
			...place,
			detail: suggestion
				? { name: node.name, suggestion }
				: { name: node.name },
			fix: suggestion ? { ...place, insert: suggestion } : undefined
		});
	}

	/** Notes a condition whose value is known not to be true or false: `lines[qty]`. */
	#condition(node: Node, scope: Scope) {
		const s = shapeOf(node, scope);
		if (!isScalar(s) || s.kind === 'boolean') return;
		const name = node.type === 'name' ? node.name : '';
		this.#note({
			code: 'not_a_condition',
			...at(node),
			detail: { kind: s.kind, name }
		});
	}

	#binary(node: NodeOf<'binary'>, scope: Scope, top: boolean) {
		const { op, left, right } = node;
		if (op === '&&' || op === '||') {
			this.#condition(left, scope);
			this.#condition(right, scope);
			return;
		}
		const l = shapeOf(left, scope);
		const r = shapeOf(right, scope);
		if (
			['+', '-', '*', '/', '%'].includes(op)
			&& (op !== '+' || l.kind !== r.kind)
			&& top
		) {
			const twoWays =
				(l.kind === 'text' ? this.#twoWays(left) : undefined)
				?? (r.kind === 'text' ? this.#twoWays(right) : undefined);
			if (twoWays) {
				this.#note({
					code: 'wrong_kinds',
					...at(node),
					detail: { op, left: l.kind, right: r.kind, ...twoWays }
				});
				return;
			}
		}
		if (
			op === '+'
			&& (l.kind === 'text') !== (r.kind === 'text')
			&& isScalar(l)
			&& isScalar(r)
			// A cell that holds its amount as text joins with text as it is written.
			&& !isWritten(l)
			&& !isWritten(r)
		) {
			const other = l.kind === 'text' ? right : left;
			const kind = (l.kind === 'text' ? r : l).kind;
			this.#note({
				code: 'join_text',
				...at(node),
				detail: { kind },
				fix: this.#wrap(other, 'string')
			});
			return;
		}
		const numbers = holdsNumber(l) && holdsNumber(r);
		if (isDate(l) && isDate(r) && l.kind !== r.kind && op !== '+' && !numbers) {
			const moment = l.kind === 'moment' ? left : right;
			this.#note({
				code: 'moment_and_day',
				...at(node),
				detail: {},
				fix: this.#wrap(moment, 'date')
			});
			return;
		}
		if (
			['-', '*', '/', '%'].includes(op)
			&& (l.kind === 'text' || r.kind === 'text')
		) {
			this.#note({
				code: 'wrong_kinds',
				...at(node),
				detail: { op, left: l.kind, right: r.kind }
			});
			return;
		}
		if ((op === '==' || op === '!=') && top) {
			this.#caseOnly(left, right);
			this.#caseOnly(right, left);
		}
		if (op === 'in' && top && right.type === 'list')
			for (const item of right.items) this.#caseOnly(left, item);
	}

	/** Finds a value of a column that could be two numbers, `28,893`, with the column as the formula writes it. */
	#twoWays(node: Node) {
		if (node.type !== 'name') return undefined;
		const values = this.#options.valuesOf?.(node.name);
		const twoWays = values && [...values.keys()].find(readsTwoWays);
		return twoWays === undefined
			? undefined
			: { twoWays, field: this.#text.slice(node.start, node.end) };
	}

	/** Wraps a part in a call: `qty` becomes `string(qty)`. */
	#wrap(node: Node, name: string): TextFix {
		return {
			start: node.start,
			end: node.end,
			insert: `${name}(${this.#text.slice(node.start, node.end)})`
		};
	}

	/** Notes a text compared with a field that no value matches exactly but one does in case and accents. */
	#caseOnly(field: Node, written: Node) {
		if (
			field.type !== 'name'
			|| written.type !== 'text'
			|| !this.#options.valuesOf
		)
			return;
		const values = this.#options.valuesOf(field.name);
		if (!values || values.has(written.value)) return;
		const folded = fold(written.value);
		const match = [...values.keys()].find(
			(v) => typeof v === 'string' && fold(v) === folded
		) as string | undefined;
		if (match === undefined) return;
		const count = values.get(match) ?? 0;
		this.#note({
			code: 'case_only',
			...at(written),
			detail: {
				field: field.name,
				written: written.value,
				value: match,
				count: String(count)
			},
			fix: {
				...at(written),
				insert: `'${match.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
			}
		});
	}
}
