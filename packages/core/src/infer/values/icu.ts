// Colors ICU messages: "{count, plural, one {# order} other {# orders}}". A scanner of our own, not a
// twinkleplop grammar: a table of translations shows thousands of them, each colored in place with
// nothing to load first. twinkle.ts takes the same pieces for a fenced block.
import type { SyntaxKind, SyntaxToken } from './syntax';

/** Holds a colored piece: where it starts, where it ends, and the kind it colors as. */
export type IcuPiece = [start: number, end: number, kind: SyntaxKind];

const NAME = /\s*([\p{L}\p{N}_][\p{L}\p{N}_.-]*)\s*/uy;
const TYPE = /\s*([a-z]+)\s*/iy;
const OFFSET = /\s*(offset:)\s*(\d+)/y;
/** Matches a branch's name: a word, or the exact number `=0`. */
const BRANCH = /=\d+|[^\s{}',=#<]+/y;
const TAG = /<\/?[a-z][\w-]*\s*\/?>/iy;
/** Finds the next character of a message that may mean something. */
const SPECIAL = /['{}#<]/g;

const BRANCHED = new Set(['plural', 'selectordinal', 'select']);
const STYLED = new Set([
	'number',
	'date',
	'time',
	'duration',
	'ordinal',
	'spellout'
]);

/** Says what an open brace holds: an argument's branches, or text (a branch's, or in plain braces). */
interface Open {
	branches: boolean;
	/** Counts by a plural: `#` in its branches is the number. */
	counts: boolean;
	/** Belongs to no argument: its closing brace stays plain, as its opening one did. */
	plain?: boolean;
}

/** Runs a sticky expression at `at`. */
function matchAt(re: RegExp, text: string, at: number) {
	re.lastIndex = at;
	return re.exec(text);
}

/**
 * Finds where text quoted from the apostrophe at `at` ends: `''` is an apostrophe, and `'{` quotes up to
 * the next single one, or to the end. Undefined for an apostrophe that is only that ("don't").
 */
function quoteEnd(text: string, at: number, counts: boolean) {
	const next = text[at + 1];
	if (next === "'") return at + 2;
	if (!next || !(counts ? '{}<>#' : '{}<>').includes(next)) return undefined;
	let i = text.indexOf("'", at + 1);
	while (i >= 0 && text[i + 1] === "'") i = text.indexOf("'", i + 2);
	return i < 0 ? text.length : i + 1;
}

/** Finds the brace that closes an argument whose style starts at `at` (a skeleton, a date's pattern). */
function styleEnd(text: string, at: number) {
	let depth = 0;
	for (let i = at; i < text.length; i++) {
		const c = text[i];
		if (c === "'") i = (quoteEnd(text, i, false) ?? i + 1) - 1;
		else if (c === '{') depth++;
		else if (c === '}' && depth-- === 0) return i;
	}
	return text.length;
}

/**
 * Finds the colored pieces of an ICU message, in order; the words a translator writes are in none. A
 * message being typed, or broken, colors as far as it reads. Keeps its own stack: depth costs nothing.
 */
export function icuPieces(text: string): IcuPiece[] {
	const out: IcuPiece[] = [];
	const add = (start: number, end: number, kind: SyntaxKind) => {
		if (end > start) out.push([start, end, kind]);
	};
	const stack: Open[] = [];
	let at = 0;

	/** Reads the argument opening at `at`; false for a brace that opens none. */
	const argument = (): boolean => {
		const name = matchAt(NAME, text, at + 1);
		if (!name) return false;
		const nameEnd = at + 1 + name[0].length;
		const nameAt = text.indexOf(name[1], at + 1);
		const found = (end: number) => {
			add(at, at + 1, 'delimiter');
			add(nameAt, nameAt + name[1].length, 'variable');
			at = end;
		};
		const after = text[nameEnd];
		if (after === '}') {
			found(nameEnd + 1);
			add(nameEnd, nameEnd + 1, 'delimiter');
			return true;
		}
		// Still being typed.
		if (after === undefined) {
			found(nameEnd);
			return true;
		}
		if (after !== ',') return false;
		const type = matchAt(TYPE, text, nameEnd + 1);
		const typeEnd = nameEnd + 1 + (type?.[0].length ?? 0);
		const word = type?.[1].toLowerCase() ?? '';
		const branched = BRANCHED.has(word);
		if (!branched && !STYLED.has(word)) {
			if (text.slice(typeEnd).trim()) return false;
			found(typeEnd);
			add(nameEnd, nameEnd + 1, 'delimiter');
			return true;
		}
		const typeAt = text.indexOf(type![1], nameEnd + 1);
		found(typeEnd);
		add(nameEnd, nameEnd + 1, 'delimiter');
		add(typeAt, typeAt + word.length, 'keyword');
		if (text[at] === '}') {
			add(at, ++at, 'delimiter');
			return true;
		}
		if (text[at] !== ',') {
			// Neither a style nor branches follow: what does is text, and its brace this argument's.
			if (at < text.length) stack.push({ branches: true, counts: false });
			return true;
		}
		add(at, ++at, 'delimiter');
		if (branched) {
			const counts = word !== 'select';
			const offset = counts ? matchAt(OFFSET, text, at) : null;
			if (offset) {
				const offsetAt = text.indexOf(offset[1], at);
				at += offset[0].length;
				add(offsetAt, offsetAt + offset[1].length, 'keyword');
				add(at - offset[2].length, at, 'number');
			}
			stack.push({ branches: true, counts });
			return true;
		}
		const end = styleEnd(text, at);
		const style = text.slice(at, end);
		add(at + style.length - style.trimStart().length, end, 'string');
		at = end;
		if (at < text.length) add(at, ++at, 'delimiter');
		return true;
	};

	while (at < text.length) {
		const open = stack[stack.length - 1];
		if (open?.branches) {
			const c = text[at];
			if (c === '{') {
				add(at, ++at, 'delimiter');
				stack.push({ branches: false, counts: open.counts });
			} else if (c === '}') {
				add(at, ++at, 'delimiter');
				stack.pop();
			} else {
				const branch = matchAt(BRANCH, text, at);
				if (branch) {
					const end = at + branch[0].length;
					add(at, end, c === '=' ? 'number' : 'type');
					at = end;
				} else at++;
			}
			continue;
		}
		SPECIAL.lastIndex = at;
		const next = SPECIAL.exec(text);
		if (!next) break;
		at = next.index;
		const c = next[0];
		if (c === "'") {
			const end = quoteEnd(text, at, !!open?.counts);
			if (end) add(at, end, 'escape');
			at = end ?? at + 1;
		} else if (c === '#') {
			if (open?.counts) add(at, at + 1, 'variable');
			at++;
		} else if (c === '<') {
			const tag = matchAt(TAG, text, at);
			if (tag) add(at, at + tag[0].length, 'function');
			at += tag?.[0].length ?? 1;
		} else if (c === '}') {
			if (open && !open.plain) add(at, at + 1, 'delimiter');
			stack.pop();
			at++;
		} else if (text[at + 1] === '{') {
			// "{{name}}", like "%{name}" below, is another tool's placeholder: plain to its end.
			const end = text.indexOf('}}', at);
			at = end < 0 ? text.length : end + 2;
		} else if (text[at - 1] === '%' || !argument()) {
			stack.push({ branches: false, counts: !!open?.counts, plain: true });
			at++;
		}
	}
	return out;
}

/** Matches an argument that picks by a count, up to its first branch: `{n, plural, one {`. */
const PLURAL =
	/\{\s*[\p{L}\p{N}_.-]+\s*,\s*(?:plural|selectordinal)\s*,\s*(?:offset:\s*\d+\s*)?(?:=\d+|zero|one|two|few|many|other)\s*\{/u;
const SELECT = /\{\s*[\p{L}\p{N}_.-]+\s*,\s*select\s*,\s*[\p{L}\p{N}_-]+\s*\{/u;
const OTHER = /[\s},]other\s*\{/;

/**
 * Tells whether a text is an ICU message beyond doubt: it holds an argument with branches. A select's
 * branches may have any name, so one also needs the `other` ICU asks of it. "Hello {name}" could
 * be anything: only the options, or a catalog around it, say so.
 */
export const isIcu = (text: string): boolean =>
	text.includes('{')
	&& (PLURAL.test(text) || (SELECT.test(text) && OTHER.test(text)));

/** Splits an ICU message into colored pieces and the plain text between them. */
export function icuTokens(text: string): SyntaxToken[] {
	const out: SyntaxToken[] = [];
	let at = 0;
	for (const [start, end, kind] of icuPieces(text)) {
		if (start > at) out.push({ text: text.slice(at, start) });
		out.push({ text: text.slice(start, end), kind });
		at = end;
	}
	if (at < text.length) out.push({ text: text.slice(at) });
	return out;
}
