// Offers what fits at the cursor while a formula is typed: the fields where a value goes, and after a
// dot the fields of what's before it and the functions for its kind. Inside brackets, names are the
// list item's fields, and `row` reaches the table's item.
import { fold } from '../fold';
import {
	accepts,
	FUNCTIONS,
	signature,
	takesList,
	type FormulaFunction,
	type ScalarKind
} from './functions';
import { nameInFormula } from './names';
import {
	itemsOf,
	marksMany,
	shapeOf,
	type RecordShape,
	type Scope,
	type Shape
} from './shapes';
import { childrenOf, parseFormula, type Node } from './syntax';

export interface Completion {
	/** Holds what the list shows: a field's name, a function's name. */
	label: string;
	/** Holds what picking it writes in place of what was typed. */
	insert: string;
	kind: 'field' | 'function' | 'keyword' | 'value';
	/** Says what a field holds (`number`, `list`), or a function's signature. */
	detail: ScalarKind | 'list' | 'record' | string;
}

export interface Completions {
	/** Holds where the text the pick replaces starts. */
	from: number;
	/** Holds where it ends: past the rest of the word the cursor is in. */
	to: number;
	items: Completion[];
}

type Place =
	| { at: 'value'; from: number; scope: Scope; inBrackets: boolean }
	| { at: 'member'; from: number; object: Node; scope: Scope };

const NAME_PART = /[\p{L}\p{N}_]/u;

/**
 * Lists what fits at `cursor` in `text`, for a table whose items have the shape `row`; undefined
 * where nothing does: inside a text, after a finished value.
 */
export function completeFormula(
	text: string,
	cursor: number,
	row: RecordShape,
	valuesOf?: (field: string) => ReadonlyMap<unknown, number> | undefined
): Completions | undefined {
	const before = text.slice(0, cursor);
	const { node, problems } = parseFormula(before);
	if (problems.some((p) => p.code === 'unclosedText'))
		return valuesOf && valueCompletions(text, before, node, valuesOf);
	const place = placeAt(node, cursor, { item: row, row }, false);
	if (!place) return undefined;
	const items =
		place.at === 'value'
			? valueItems(place.scope, place.inBrackets)
			: memberItems(place.object, place.scope);
	// A word the parser took as an operator (`and`, `in`) leaves a gap after it: it may still be
	// the start of a longer name (`index`), but on its own it's the operator, not a request.
	const word = wordStart(before);
	if (place.from === cursor && word < cursor) {
		const typed = before.slice(word);
		const longer = matching(items, typed).filter(
			(i) =>
				fold(i.label).startsWith(fold(typed)) && i.label.length > typed.length
		);
		return longer.length
			? { from: word, to: wordEnd(text, cursor, false), items: longer }
			: undefined;
	}
	const typed = before.slice(place.from).replace(/^`/, '');
	return {
		from: place.from,
		to: wordEnd(text, cursor, before[place.from] === '`'),
		items: matching(items, typed)
	};
}

/** Holds how many of a field's values a text's suggestions list, the most frequent first. */
const VALUES_SHOWN = 50;

/**
 * Offers a field's values inside a text being typed where it's compared with the field:
 * `status == 'pa`, `status in ['paid', 're`. Each is written as the value, closing quote included.
 */
function valueCompletions(
	text: string,
	before: string,
	node: Node,
	valuesOf: (field: string) => ReadonlyMap<unknown, number> | undefined
): Completions | undefined {
	const chain: Node[] = [node];
	for (let last = childrenOf(node).at(-1); last; last = childrenOf(last).at(-1))
		chain.push(last);
	const literal = chain.at(-1);
	if (literal?.type !== 'text') return undefined;
	const compared = comparedWith(chain.at(-2), chain.at(-3));
	if (compared?.type !== 'name') return undefined;
	const counts = valuesOf(compared.name);
	if (!counts) return undefined;
	const quote = before[literal.start];
	const typed = fold(literal.value);
	const items = [...counts]
		.filter(
			([v]) => typeof v === 'string' && v !== '' && fold(v).includes(typed)
		)
		// Those starting with what was typed first, then those holding it; each the most frequent first.
		.sort(
			(a, b) =>
				Number(!fold(a[0] as string).startsWith(typed))
					- Number(!fold(b[0] as string).startsWith(typed)) || b[1] - a[1]
		)
		.slice(0, VALUES_SHOWN)
		.map(([v, n]): Completion => {
			const value = v as string;
			const escaped = value
				.replaceAll('\\', '\\\\')
				.replaceAll(quote, `\\${quote}`);
			return {
				label: value,
				insert: `${quote}${escaped}${quote}`,
				kind: 'value',
				detail: String(n)
			};
		});
	if (!items.length) return undefined;
	// The pick replaces the text from its opening quote, and a closing quote already there.
	const closing = text[before.length] === quote ? 1 : 0;
	return { from: literal.start, to: before.length + closing, items };
}

/** Finds what a text is compared with: the other side of `==` or `!=`, or what's before `in` its list. */
function comparedWith(
	parent: Node | undefined,
	grandparent: Node | undefined
): Node | undefined {
	if (parent?.type === 'binary' && (parent.op === '==' || parent.op === '!='))
		return parent.left;
	if (parent?.type === 'list' && grandparent?.type === 'binary')
		return grandparent.op === 'in' ? grandparent.left : undefined;
	return undefined;
}

/** Finds where the word the text ends in starts; its length when it ends in none. */
function wordStart(text: string): number {
	let from = text.length;
	while (from > 0 && NAME_PART.test(text[from - 1])) from--;
	return from;
}

/** Finds where the cursor stands, following the parts written last down to the one it's in. */
function placeAt(
	node: Node,
	cursor: number,
	scope: Scope,
	inBrackets: boolean
): Place | undefined {
	// Only a word being typed or a gap decides; a part around them ends wherever its last token did.
	switch (node.type) {
		case 'missing':
			return node.start === cursor
				? { at: 'value', from: cursor, scope, inBrackets }
				: undefined;
		case 'name':
			return node.end === cursor
				? { at: 'value', from: node.start, scope, inBrackets }
				: undefined;
		case 'field':
			return node.end === cursor
				? { at: 'member', from: node.nameStart, object: node.object, scope }
				: undefined;
		case 'where':
			return placeAt(node.condition, cursor, inside(node.object, scope), true);
		case 'each':
			return placeAt(node.body, cursor, inside(node.object, scope), true);
		default: {
			const last = childrenOf(node).at(-1);
			return last && placeAt(last, cursor, scope, inBrackets);
		}
	}
}

/** Gives the scope inside a list's or record's brackets: its item's fields. */
const inside = (object: Node, scope: Scope): Scope => ({
	...scope,
	item: itemsOf(shapeOf(object, scope))
});

/** Ends the replaced text past the rest of the word, or the backtick name, the cursor is in. */
function wordEnd(text: string, cursor: number, quoted: boolean): number {
	if (quoted) {
		const close = text.indexOf('`', cursor);
		return close === -1 ? text.length : close + 1;
	}
	let to = cursor;
	while (to < text.length && NAME_PART.test(text[to])) to++;
	return to;
}

/** Describes a shape in one word, for the list. */
const kindWord = (s: Shape): Completion['detail'] => s.kind;

function fieldItems(s: Shape): Completion[] {
	if (s.kind !== 'record') return [];
	return [...s.fields].map(([name, shape]) => ({
		label: name,
		insert: nameInFormula(name),
		kind: 'field',
		detail: kindWord(shape)
	}));
}

const functionItem = (f: FormulaFunction, member: boolean): Completion => ({
	label: f.name,
	insert:
		(member ? f.more.length - (f.optional ?? 0) : f.takes.length) === 0
			? `${f.name}()`
			: `${f.name}(`,
	kind: 'function',
	detail: signature(f)
});

const KEYWORDS = ['true', 'false', 'null'];

function valueItems(scope: Scope, inBrackets: boolean): Completion[] {
	return [
		...fieldItems(scope.item),
		// Inside brackets: the list's item itself, which a list of plain values needs, and the table's item.
		...(inBrackets
			? [
					{
						label: '@',
						insert: '@',
						kind: 'keyword',
						detail: kindWord(scope.item)
					} as const,
					{
						label: 'row',
						insert: 'row',
						kind: 'keyword',
						detail: 'record'
					} as const
				]
			: []),
		...FUNCTIONS.map((f) => functionItem(f, false)),
		...KEYWORDS.map((k): Completion => ({
			label: k,
			insert: k,
			kind: 'keyword',
			detail: ''
		}))
	];
}

function memberItems(object: Node, scope: Scope): Completion[] {
	const s = shapeOf(object, scope);
	const member = (fs: readonly FormulaFunction[]) =>
		fs.filter((f) => f.takes.length).map((f) => functionItem(f, true));
	if (s.kind === 'list') {
		const item = s.of;
		const lists = FUNCTIONS.filter(takesList);
		if (!marksMany(object)) return member(lists);
		const each =
			item.kind === 'list' || item.kind === 'record'
				? []
				: FUNCTIONS.filter((f) => !takesList(f) && takes(f, item));
		return [...fieldItems(item), ...member(lists), ...member(each)];
	}
	if (s.kind === 'record')
		return [
			...fieldItems(s),
			...member(FUNCTIONS.filter((f) => f.takes.includes('value')))
		];
	return member(FUNCTIONS.filter((f) => !onlyLists(f) && takes(f, s)));
}

/** Decides whether a function takes what a part holds: a cell that holds its amount as text gives either. */
const takes = (f: FormulaFunction, s: Shape) =>
	(s.kind !== 'list' && s.kind !== 'record' && accepts(f, s.kind))
	|| ('written' in s && !!s.written && accepts(f, 'text'));

const onlyLists = (f: FormulaFunction) =>
	f.takes.length === 1 && f.takes[0] === 'list';

/** Keeps the items whose label starts with what was typed, then those containing it; case and accents aside. */
function matching(items: Completion[], typed: string): Completion[] {
	if (!typed) return items;
	const t = fold(typed);
	const starts: Completion[] = [];
	const has: Completion[] = [];
	for (const item of items) {
		const label = fold(item.label);
		if (label.startsWith(t)) starts.push(item);
		else if (label.includes(t)) has.push(item);
	}
	return [...starts, ...has];
}
