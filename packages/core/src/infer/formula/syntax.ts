// Reads a formula's text into a syntax tree. The parser
// never throws: a mistake becomes a problem with its place, and a missing part a `missing` node, so
// a formula still being typed has a tree that completion and checking can read. Brackets and
// parentheses left open at the end are closed as if typed.

import { msIn } from '../values/unit-table';

/** Names a duration literal's unit: seconds, minutes, hours, days, weeks. */
export type DurationUnit = 's' | 'm' | 'h' | 'd' | 'w';

/** Gives each duration unit's length in milliseconds. */
export const UNIT_MS: Record<DurationUnit, number> = {
	s: msIn('s'),
	m: msIn('min'),
	h: msIn('h'),
	d: msIn('d'),
	w: msIn('w')
};

export type BinaryOp =
	| '||'
	| '&&'
	| '=='
	| '!='
	| '<'
	| '<='
	| '>'
	| '>='
	| 'in'
	| '+'
	| '-'
	| '*'
	| '/'
	| '%';

interface At {
	/** Holds where the node starts in the text. */
	start: number;
	/** Holds where it ends, exclusive. */
	end: number;
}

/** Describes one part of a formula; `missing` stands where a value should be and isn't. */
export type Node = At
	& (
		| { type: 'number'; value: number }
		| { type: 'duration'; value: number; unit: DurationUnit }
		| { type: 'text'; value: string }
		| { type: 'boolean'; value: boolean }
		| { type: 'null' }
		| { type: 'list'; items: Node[] }
		| { type: 'name'; name: string; quoted: boolean }
		| {
				type: 'field';
				object: Node;
				name: string;
				quoted: boolean;
				/** Holds where the name after the dot starts. */
				nameStart: number;
		  }
		| {
				type: 'call';
				name: string;
				args: Node[];
				/** Tells whether it was written after its first value (`x.f()`), which is then `args[0]`. */
				method: boolean;
				nameStart: number;
				nameEnd: number;
		  }
		| { type: 'index'; object: Node; index: number }
		| { type: 'every'; object: Node }
		| { type: 'where'; object: Node; condition: Node }
		| { type: 'each'; object: Node; body: Node }
		| { type: 'unary'; op: '!' | '-'; operand: Node }
		| { type: 'binary'; op: BinaryOp; left: Node; right: Node }
		| { type: 'ternary'; test: Node; then: Node; otherwise: Node }
		| { type: 'self' }
		| { type: 'missing' }
	);

export type NodeOf<T extends Node['type']> = Extract<Node, { type: T }>;

/**
 * Names a mistake in the text. Most carry what to write instead (`write`), for the hint:
 * `assign` is `=` for `==`, `strictEquals` `===` or `!==`, `notEquals` `<>`, `ampersand` `&` for `+`,
 * `singleBar` `|` for `||`, `wordOperator` `and`, `or` or `not`.
 */
export type SyntaxCode =
	| 'unexpected'
	| 'expected'
	| 'unclosedText'
	| 'unclosedName'
	| 'emptyName'
	| 'assign'
	| 'strictEquals'
	| 'notEquals'
	| 'ampersand'
	| 'singleBar'
	| 'wordOperator'
	| 'tooLong'
	| 'tooDeep';

export interface SyntaxProblem extends At {
	code: SyntaxCode;
	/** Holds the text found, for `unexpected`. */
	found?: string;
	/** Holds what was expected (`)`, `]`, `:`, `value`, `name`), or what to write instead. */
	write?: string;
}

export interface Parsed {
	node: Node;
	problems: SyntaxProblem[];
}

type TokenKind =
	| 'number'
	| 'duration'
	| 'text'
	| 'name'
	| 'quoted'
	| 'op'
	| 'end'
	| 'bad';

interface Token extends At {
	kind: TokenKind;
	/** Holds the token as written; for text and quoted names, what's between the quotes. */
	text: string;
	value?: number;
	unit?: DurationUnit;
}

const OPS = [
	'===',
	'!==',
	'==',
	'!=',
	'<=',
	'>=',
	'&&',
	'||',
	'<>',
	'=',
	'<',
	'>',
	'!',
	'+',
	'-',
	'*',
	'/',
	'%',
	'?',
	':',
	'.',
	',',
	'(',
	')',
	'[',
	']',
	'&',
	'|',
	'@'
];

const NAME_START = /[\p{L}_]/u;
const NAME_PART = /[\p{L}\p{N}_]/u;
const DIGIT = /[0-9]/;
const ESCAPES: Record<string, string> = {
	n: '\n',
	t: '\t',
	r: '\r',
	'\\': '\\',
	"'": "'",
	'"': '"'
};

/** Reads a text in single or double quotes from its opening quote, its escapes (a new line, a quote, a code point in hex) undone. */
function readText(
	text: string,
	start: number,
	problems: SyntaxProblem[]
): Token {
	const quote = text[start];
	let value = '';
	let i = start + 1;
	while (i < text.length && text[i] !== quote) {
		if (text[i] !== '\\' || i + 1 === text.length) {
			value += text[i++];
			continue;
		}
		const e = text[i + 1];
		const hex = text.slice(i + 2, i + 6);
		if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(hex)) {
			value += String.fromCharCode(parseInt(hex, 16));
			i += 6;
		} else {
			// An escape that means nothing keeps its backslash, so `\d` in a pattern stays `\d`.
			value += ESCAPES[e] ?? `\\${e}`;
			i += 2;
		}
	}
	if (i < text.length) i++;
	else problems.push({ code: 'unclosedText', start, end: i });
	return { kind: 'text', text: value, start, end: i };
}

/** Splits a formula into tokens, reporting an unclosed text or name as it goes. */
function tokenize(text: string, problems: SyntaxProblem[]): Token[] {
	const out: Token[] = [];
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (/\s/.test(c)) {
			i++;
			continue;
		}
		const start = i;
		if (DIGIT.test(c)) {
			while (DIGIT.test(text[i] ?? '')) i++;
			if (text[i] === '.' && DIGIT.test(text[i + 1] ?? '')) {
				i++;
				while (DIGIT.test(text[i] ?? '')) i++;
			}
			const value = Number(text.slice(start, i));
			const unit = text[i];
			if (unit in UNIT_MS && !NAME_PART.test(text[i + 1] ?? '')) {
				i++;
				out.push({
					kind: 'duration',
					text: text.slice(start, i),
					value,
					unit: unit as DurationUnit,
					start,
					end: i
				});
			} else
				out.push({
					kind: 'number',
					text: text.slice(start, i),
					value,
					start,
					end: i
				});
			continue;
		}
		if (c === "'" || c === '"') {
			const token = readText(text, start, problems);
			i = token.end;
			out.push(token);
			continue;
		}
		if (c === '`') {
			const close = text.indexOf('`', i + 1);
			const end = close === -1 ? text.length : close;
			const name = text.slice(i + 1, end);
			i = close === -1 ? text.length : close + 1;
			if (close === -1) problems.push({ code: 'unclosedName', start, end: i });
			else if (!name) problems.push({ code: 'emptyName', start, end: i });
			out.push({ kind: 'quoted', text: name, start, end: i });
			continue;
		}
		// `@id`, `@type`: a field JSON-LD names with an @, read as a name; `@` alone is the item.
		if (c === '@' && NAME_START.test(text[i + 1] ?? '')) {
			i++;
			while (i < text.length && NAME_PART.test(text[i])) i++;
			out.push({ kind: 'name', text: text.slice(start, i), start, end: i });
			continue;
		}
		if (NAME_START.test(c)) {
			while (i < text.length && NAME_PART.test(text[i])) i++;
			out.push({ kind: 'name', text: text.slice(start, i), start, end: i });
			continue;
		}
		const op = OPS.find((o) => text.startsWith(o, i));
		if (op) {
			i += op.length;
			out.push({ kind: 'op', text: op, start, end: i });
			continue;
		}
		// One character, or a whole surrogate pair.
		i += text.codePointAt(i)! > 0xffff ? 2 : 1;
		out.push({ kind: 'bad', text: text.slice(start, i), start, end: i });
	}
	out.push({ kind: 'end', text: '', start: text.length, end: text.length });
	return out;
}

/** Gives each binary operator's binding power: higher binds tighter. */
const POWER: Record<BinaryOp | '?', number> = {
	'?': 1,
	'||': 2,
	'&&': 3,
	'==': 4,
	'!=': 4,
	'<': 5,
	'<=': 5,
	'>': 5,
	'>=': 5,
	in: 5,
	'+': 6,
	'-': 6,
	'*': 7,
	'/': 7,
	'%': 7
};

/** Reads a token in operator position written as another language would, as the operator meant. */
const MISTAKEN: Record<string, { op: BinaryOp; code: SyntaxCode }> = {
	'=': { op: '==', code: 'assign' },
	'===': { op: '==', code: 'strictEquals' },
	'!==': { op: '!=', code: 'strictEquals' },
	'<>': { op: '!=', code: 'notEquals' },
	'&': { op: '+', code: 'ampersand' },
	'|': { op: '||', code: 'singleBar' },
	and: { op: '&&', code: 'wordOperator' },
	or: { op: '||', code: 'wordOperator' }
};

const STARTS_VALUE = new Set<TokenKind>([
	'number',
	'duration',
	'text',
	'name',
	'quoted'
]);

class Parser {
	readonly #tokens: Token[];
	readonly problems: SyntaxProblem[];
	#i = 0;

	constructor(tokens: Token[], problems: SyntaxProblem[]) {
		this.#tokens = tokens;
		this.problems = problems;
	}

	get #peek(): Token {
		return this.#tokens[this.#i];
	}

	#next(): Token {
		const t = this.#tokens[this.#i];
		if (t.kind !== 'end') this.#i++;
		return t;
	}

	#isOp(text: string, t = this.#peek): boolean {
		return t.kind === 'op' && t.text === text;
	}

	/** Ends where the last token taken ends. */
	get #lastEnd(): number {
		return this.#i === 0 ? 0 : this.#tokens[this.#i - 1].end;
	}

	/** Takes a closing `)`, `]` or `:`; at the end of the text it's taken as typed, elsewhere reported. */
	#expect(op: string) {
		if (this.#isOp(op)) {
			this.#next();
			return;
		}
		const t = this.#peek;
		this.problems.push({
			code: 'expected',
			write: op,
			start: t.start,
			end: t.end
		});
	}

	/** Reads the whole formula, reporting anything left after it. */
	formula(): Node {
		const node = this.expression(1);
		const rest = this.#peek;
		if (rest.kind !== 'end')
			this.problems.push({
				code: 'unexpected',
				found: rest.text,
				start: rest.start,
				end: this.#tokens.at(-1)!.start
			});
		return node;
	}

	/** Reads operators binding at least as tightly as `min`. */
	expression(min: number): Node {
		let left = this.#unary();
		for (;;) {
			const t = this.#peek;
			const found = this.#binaryAt(t);
			if (!found) break;
			const power = POWER[found.op];
			if (power < min) break;
			this.#next();
			if (found.code)
				this.problems.push({
					code: found.code,
					write: found.op === '?' ? undefined : found.op,
					found: t.text,
					start: t.start,
					end: t.end
				});
			if (found.op === '?') {
				const then = this.expression(1);
				this.#expect(':');
				const otherwise = this.expression(1);
				left = {
					type: 'ternary',
					test: left,
					then,
					otherwise,
					start: left.start,
					end: otherwise.end
				};
				continue;
			}
			const right = this.expression(power + 1);
			left = {
				type: 'binary',
				op: found.op,
				left,
				right,
				start: left.start,
				end: Math.max(right.end, t.end)
			};
		}
		return left;
	}

	/** Reads the token after a value as a binary operator, or the ternary's `?`, if it is one. */
	#binaryAt(t: Token): { op: BinaryOp | '?'; code?: SyntaxCode } | undefined {
		if (t.kind === 'op') {
			if (t.text === '?') return { op: '?' };
			if (t.text in POWER) return { op: t.text as BinaryOp };
			return MISTAKEN[t.text];
		}
		if (t.kind === 'name') {
			if (t.text === 'in') return { op: 'in' };
			return MISTAKEN[t.text];
		}
		return undefined;
	}

	#unary(): Node {
		const t = this.#peek;
		const word =
			t.kind === 'name'
			&& t.text === 'not'
			&& this.#startsValue(this.#tokens[this.#i + 1]);
		if (this.#isOp('!') || this.#isOp('-') || word) {
			this.#next();
			if (word)
				this.problems.push({
					code: 'wordOperator',
					write: '!',
					found: 'not',
					start: t.start,
					end: t.end
				});
			const operand = this.#unary();
			return {
				type: 'unary',
				op: t.text === '-' ? '-' : '!',
				operand,
				start: t.start,
				end: Math.max(operand.end, t.end)
			};
		}
		return this.#postfix(this.#primary());
	}

	#startsValue(t: Token | undefined): boolean {
		return (
			!!t
			&& (STARTS_VALUE.has(t.kind)
				|| this.#isOp('(', t)
				|| this.#isOp('[', t)
				|| this.#isOp('!', t))
		);
	}

	#primary(): Node {
		const t = this.#peek;
		const at = { start: t.start, end: t.end };
		switch (t.kind) {
			case 'number':
				this.#next();
				return { type: 'number', value: t.value!, ...at };
			case 'duration':
				this.#next();
				return { type: 'duration', value: t.value!, unit: t.unit!, ...at };
			case 'text':
				this.#next();
				return { type: 'text', value: t.text, ...at };
			case 'quoted':
				this.#next();
				return { type: 'name', name: t.text, quoted: true, ...at };
			case 'name':
				return this.#word(t);
			case 'op':
				if (t.text === '(') {
					this.#next();
					// The parentheses only group: the part keeps its own place, which completion replaces from.
					const inner = this.expression(1);
					this.#expect(')');
					return inner;
				}
				if (t.text === '@') {
					this.#next();
					return { type: 'self', ...at };
				}
				if (t.text === '[') {
					this.#next();
					const items = this.#list(']');
					return { type: 'list', items, start: t.start, end: this.#lastEnd };
				}
				break;
			case 'bad':
				this.#next();
				this.problems.push({ code: 'unexpected', found: t.text, ...at });
				return { type: 'missing', ...at };
			default:
				break;
		}
		this.problems.push({
			code: 'expected',
			write: 'value',
			start: t.start,
			end: t.end
		});
		return { type: 'missing', start: t.start, end: t.start };
	}

	/** Reads a word: a keyword value, a function called by name, or a field. */
	#word(t: Token): Node {
		this.#next();
		const at = { start: t.start, end: t.end };
		if (t.text === 'true' || t.text === 'false')
			return { type: 'boolean', value: t.text === 'true', ...at };
		if (t.text === 'null') return { type: 'null', ...at };
		if (this.#isOp('(')) {
			this.#next();
			const args = this.#list(')');
			return {
				type: 'call',
				name: t.text,
				args,
				method: false,
				nameStart: t.start,
				nameEnd: t.end,
				start: t.start,
				end: this.#lastEnd
			};
		}
		return { type: 'name', name: t.text, quoted: false, ...at };
	}

	/** Reads values separated by commas up to `close`, which an empty list may follow at once. */
	#list(close: string): Node[] {
		const items: Node[] = [];
		if (this.#isOp(close)) {
			this.#next();
			return items;
		}
		for (;;) {
			items.push(this.expression(1));
			if (this.#isOp(',')) {
				this.#next();
				continue;
			}
			break;
		}
		this.#expect(close);
		return items;
	}

	/** Reads what follows a value: `.name`, `.f(…)`, `.(…)`, `[]`, `[0]` and `[condition]`. */
	#postfix(node: Node): Node {
		for (;;) {
			if (this.#isOp('.')) {
				const dot = this.#next();
				node = this.#afterDot(node, dot);
				continue;
			}
			if (this.#isOp('[')) {
				this.#next();
				node = this.#bracket(node);
				continue;
			}
			return node;
		}
	}

	#afterDot(object: Node, dot: Token): Node {
		const t = this.#peek;
		if (t.kind === 'name' || t.kind === 'quoted') {
			this.#next();
			if (t.kind === 'name' && this.#isOp('(')) {
				this.#next();
				const args = this.#list(')');
				return {
					type: 'call',
					name: t.text,
					args: [object, ...args],
					method: true,
					nameStart: t.start,
					nameEnd: t.end,
					start: object.start,
					end: this.#lastEnd
				};
			}
			return {
				type: 'field',
				object,
				name: t.text,
				quoted: t.kind === 'quoted',
				nameStart: t.start,
				start: object.start,
				end: t.end
			};
		}
		if (this.#isOp('(')) {
			this.#next();
			const body = this.expression(1);
			this.#expect(')');
			return {
				type: 'each',
				object,
				body,
				start: object.start,
				end: this.#lastEnd
			};
		}
		this.problems.push({
			code: 'expected',
			write: 'name',
			start: t.start,
			end: t.end
		});
		return {
			type: 'field',
			object,
			name: '',
			quoted: false,
			nameStart: dot.end,
			start: object.start,
			end: dot.end
		};
	}

	/** Reads what's in brackets after a value: nothing, a position written as a whole number, or a condition. */
	#bracket(object: Node): Node {
		if (this.#isOp(']')) {
			this.#next();
			return { type: 'every', object, start: object.start, end: this.#lastEnd };
		}
		const index = this.#position();
		if (index !== undefined)
			return {
				type: 'index',
				object,
				index,
				start: object.start,
				end: this.#lastEnd
			};
		const condition = this.expression(1);
		this.#expect(']');
		return {
			type: 'where',
			object,
			condition,
			start: object.start,
			end: this.#lastEnd
		};
	}

	/** Takes a whole number, maybe negative, standing alone in brackets, and gives it; else takes nothing. */
	#position(): number | undefined {
		let j = this.#i;
		const minus = this.#isOp('-', this.#tokens[j]);
		if (minus) j++;
		const n = this.#tokens[j];
		if (
			n.kind !== 'number'
			|| n.text.includes('.')
			|| !this.#isOp(']', this.#tokens[j + 1])
		)
			return undefined;
		this.#i = j + 2;
		return minus ? -n.value! : n.value!;
	}
}

/** Names what a piece of a formula is, for coloring it. */
export type TokenColor =
	| 'number'
	| 'text'
	| 'boolean'
	| 'keyword'
	| 'function'
	| 'field'
	| 'operator'
	| 'punctuation'
	| 'bad';

export interface ColoredToken extends At {
	color: TokenColor;
}

const PUNCTUATION = new Set(['(', ')', '[', ']', ',', '.', '?', ':']);
const KEYWORDS = new Set(['in', 'row', 'and', 'or', 'not', '@']);

/** Splits a formula into the pieces a box colors: a name before `(` is a function, any other a field. */
export function colorTokens(text: string): ColoredToken[] {
	const tokens = tokenize(text, []);
	return tokens
		.filter((t) => t.kind !== 'end')
		.map((t, i) => ({
			start: t.start,
			end: t.end,
			color: colorOf(t, tokens[i + 1])
		}));
}

function colorOf(t: Token, next: Token): TokenColor {
	switch (t.kind) {
		case 'number':
		case 'duration':
			return 'number';
		case 'text':
			return 'text';
		case 'quoted':
			return 'field';
		case 'bad':
			return 'bad';
		case 'op':
			if (t.text === '@') return 'keyword';
			return PUNCTUATION.has(t.text) ? 'punctuation' : 'operator';
		default:
			if (t.text === 'true' || t.text === 'false' || t.text === 'null')
				return 'boolean';
			if (KEYWORDS.has(t.text)) return 'keyword';
			return next.kind === 'op' && next.text === '(' ? 'function' : 'field';
	}
}

/** Reads a formula into its syntax tree and the problems found in its text. */
/** Holds the longest formula read, and the deepest its brackets and parentheses may nest: past either, the parser's recursion could run out of stack. */
export const MAX_FORMULA_LENGTH = 4000;
export const MAX_NESTING = 64;

export function parseFormula(text: string): Parsed {
	const problems: SyntaxProblem[] = [];
	const refuse = (code: SyntaxCode): Parsed => ({
		node: { type: 'missing', start: 0, end: 0 },
		problems: [{ code, start: 0, end: text.length }]
	});
	if (text.length > MAX_FORMULA_LENGTH) return refuse('tooLong');
	const tokens = tokenize(text, problems);
	// What nests: brackets, a ternary's ? until its :, and a run of ! or - in front of a value.
	let depth = 0;
	let run = 0;
	for (const t of tokens) {
		const op = t.kind === 'op' ? t.text : '';
		if (op === '(' || op === '[' || op === '?') depth++;
		else if (op === ')' || op === ']' || op === ':') depth--;
		run = op === '!' || op === '-' ? run + 1 : 0;
		if (depth > MAX_NESTING || run > MAX_NESTING) return refuse('tooDeep');
	}
	const parser = new Parser(tokens, problems);
	const node = parser.formula();
	return { node, problems };
}

/** Describes a change to a formula's text: `insert` in place of what's from `start` to `end`. */
export interface TextFix {
	start: number;
	end: number;
	insert: string;
}

/** Lists the mistakes whose fix is known: an operator another language writes, for ours. */
const FIXABLE = new Set<SyntaxCode>([
	'assign',
	'strictEquals',
	'notEquals',
	'ampersand',
	'singleBar',
	'wordOperator'
]);

/**
 * Gives the change that fixes a problem, where the parser knows it: `and` becomes `&&`. A `not`
 * becomes `!` against what it negates (`not paid` is `!paid`).
 */
export function fixOf(text: string, p: SyntaxProblem): TextFix | undefined {
	if (!FIXABLE.has(p.code) || !p.write) return undefined;
	let end = p.end;
	if (p.write === '!') while (/\s/.test(text[end] ?? '')) end++;
	return { start: p.start, end, insert: p.write };
}

/** Lists a node's parts, in the order they're written. */
export function childrenOf(node: Node): Node[] {
	switch (node.type) {
		case 'list':
			return node.items;
		case 'field':
		case 'every':
		case 'index':
			return [node.object];
		case 'call':
			return node.args;
		case 'where':
			return [node.object, node.condition];
		case 'each':
			return [node.object, node.body];
		case 'unary':
			return [node.operand];
		case 'binary':
			return [node.left, node.right];
		case 'ternary':
			return [node.test, node.then, node.otherwise];
		default:
			return [];
	}
}

/** Writes a tree as nested parentheses, so a spec or the formula lab shows how a formula grouped. */
export function treeText(n: Node): string {
	const all = (ns: Node[]) => ns.map(treeText).join(' ');
	switch (n.type) {
		case 'number':
			return String(n.value);
		case 'duration':
			return `${n.value}${n.unit}`;
		case 'text':
			return `'${n.value}'`;
		case 'boolean':
			return String(n.value);
		case 'null':
			return 'null';
		case 'list':
			return `[${all(n.items)}]`;
		case 'name':
			return n.quoted ? `\`${n.name}\`` : n.name;
		case 'field':
			return `(. ${treeText(n.object)} ${n.name || '?'})`;
		case 'call':
			return `(${n.name}${n.method ? '.' : ''} ${all(n.args)})`;
		case 'index':
			return `(at ${treeText(n.object)} ${n.index})`;
		case 'every':
			return `(every ${treeText(n.object)})`;
		case 'where':
			return `(where ${treeText(n.object)} ${treeText(n.condition)})`;
		case 'each':
			return `(each ${treeText(n.object)} ${treeText(n.body)})`;
		case 'unary':
			return `(${n.op} ${treeText(n.operand)})`;
		case 'binary':
			return `(${n.op} ${treeText(n.left)} ${treeText(n.right)})`;
		case 'ternary':
			return `(? ${all([n.test, n.then, n.otherwise])})`;
		case 'self':
			return '@';
		case 'missing':
			return '_';
	}
}
