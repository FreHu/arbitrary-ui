// Turns a `link` option's formula into a link for one item. Text written in quotes is the link's
// structure and stays as written; every value from the data is encoded for where it lands (a path,
// the query, the fragment), so whatever characters it holds, it arrives in the link as written.
import { hasScheme } from '../guards';
import {
	compileFormula,
	type CompileOptions,
	type FormulaError
} from './compile';
import { parseFormula, type Node } from './syntax';
import { Day, isBlank, Money, Moment, textOf } from './values';

/** Holds one piece of a link: written in quotes, or worked out from the item. */
interface Piece {
	text: string;
	literal: boolean;
}

/** Gives an item's pieces, or null when a value it needs is empty or fails. */
type Pieces = (cells: Record<string, unknown>) => Piece[] | null;

/** Holds a link formula ready to run, or why it can't. */
export type LinkFormula =
	| {
			run: (cells: Record<string, unknown>) => string | undefined;
			reads: string[];
	  }
	| { error: FormulaError };

class Refused extends Error {
	readonly error: FormulaError;
	constructor(error: FormulaError) {
		super(error.code);
		this.error = error;
	}
}

/** Tells whether a part joins text into the link: quoted text, or a `+` with quoted text in it. */
const joinsText = (n: Node): boolean =>
	n.type === 'text'
	|| (n.type === 'binary'
		&& n.op === '+'
		&& (joinsText(n.left) || joinsText(n.right)));

/** Gives a value as text for a link; undefined for an empty one, a list or a record. */
function linkText(v: unknown): string | undefined {
	if (isBlank(v)) return undefined;
	if (v instanceof Day || v instanceof Moment || v instanceof Money)
		return textOf(v);
	if (typeof v === 'object') return undefined;
	return textOf(v);
}

/** Builds the pieces of `node`, compiling each part that comes from the data as a formula of its own. */
function build(
	node: Node,
	text: string,
	reads: Set<string>,
	clock: CompileOptions
): Pieces {
	if (node.type === 'text') {
		const piece = [{ text: node.value, literal: true }];
		return () => piece;
	}
	if (node.type === 'null') return () => null;
	if (joinsText(node) && node.type === 'binary') {
		const left = build(node.left, text, reads, clock);
		const right = build(node.right, text, reads, clock);
		return (cells) => {
			const a = left(cells);
			const b = a && right(cells);
			return a && b ? [...a, ...b] : null;
		};
	}
	if (node.type === 'ternary') {
		const test = data(node.test, text, reads, clock);
		const then = build(node.then, text, reads, clock);
		const otherwise = build(node.otherwise, text, reads, clock);
		return (cells) => {
			const c = test(cells);
			if (c === true) return then(cells);
			return c === false || isBlank(c) ? otherwise(cells) : null;
		};
	}
	const value = data(node, text, reads, clock);
	return (cells) => {
		const t = linkText(value(cells));
		return t === undefined ? null : [{ text: t, literal: false }];
	};
}

/** Compiles a part of the formula as a formula of its own; a fault for one item gives nothing. */
function data(
	node: Node,
	text: string,
	reads: Set<string>,
	clock: CompileOptions
): (cells: Record<string, unknown>) => unknown {
	const f = compileFormula(text.slice(node.start, node.end), clock);
	if ('error' in f)
		throw new Refused({
			...f.error,
			start: f.error.start + node.start,
			end: f.error.end + node.start
		});
	for (const r of f.reads) reads.add(r);
	return (cells) => {
		try {
			return f.run(cells);
		} catch {
			return null;
		}
	};
}

type Place = 'path' | 'query' | 'fragment';

/** Follows the place in a link past text written into it: `?` starts the query, `#` the fragment. */
function placeAfter(place: Place, s: string): Place {
	let at = place;
	for (const c of s)
		if (c === '#') return 'fragment';
		else if (c === '?' && at === 'path') at = 'query';
	return at;
}

/** Encodes a value for its place: in a path its slashes stay folders, elsewhere nothing is left as is. */
const encodedIn = (place: Place, s: string) =>
	place === 'path'
		? s.split('/').map(encodeURIComponent).join('/')
		: encodeURIComponent(s);

/**
 * Joins the pieces into a link: quoted text as written, each value encoded for its place. A value
 * that starts the link and is an address of its own (`https://…`) is taken as written: it is the link.
 */
export function joinedLink(pieces: readonly Piece[]): string {
	let out = '';
	let place: Place = 'path';
	for (const p of pieces) {
		const asWritten = p.literal || (out === '' && hasScheme(p.text));
		out += asWritten ? p.text : encodedIn(place, p.text);
		if (asWritten) place = placeAfter(place, p.text);
	}
	return out;
}

/** Remembers each link formula compiled, by its text and clock: the same option runs for every cell. */
const COMPILED = new Map<string, LinkFormula>();
const MAX_COMPILED = 200;

/** Compiles a `link` option's formula, or says why it can't run. */
export function compileLink(
	text: string,
	clock: CompileOptions = {}
): LinkFormula {
	const id = [clock.today, clock.now?.getTime(), clock.timeZone, text].join(
		'\n'
	);
	const known = COMPILED.get(id);
	if (known) return known;
	let out: LinkFormula;
	const { node, problems } = parseFormula(text);
	if (problems.length) {
		const p = problems[0];
		out = { error: { code: 'syntax', start: p.start, end: p.end, problem: p } };
	} else {
		const reads = new Set<string>();
		try {
			const pieces = build(node, text, reads, clock);
			out = {
				run: (cells) => {
					const ps = pieces(cells);
					return ps ? joinedLink(ps) : undefined;
				},
				reads: [...reads]
			};
		} catch (e) {
			if (!(e instanceof Refused)) throw e;
			out = { error: e.error };
		}
	}
	if (COMPILED.size >= MAX_COMPILED) COMPILED.clear();
	COMPILED.set(id, out);
	return out;
}
