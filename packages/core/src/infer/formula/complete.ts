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
	itemOf,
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
	kind: 'field' | 'function' | 'keyword';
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
	row: RecordShape
): Completions | undefined {
	const before = text.slice(0, cursor);
	const { node, problems } = parseFormula(before);
	if (problems.some((p) => p.code === 'unclosedText')) return undefined;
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

/** Gives the scope inside a list's brackets: its item's fields. */
const inside = (object: Node, scope: Scope): Scope => ({
	...scope,
	item: itemOf(shapeOf(object, scope))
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
		...(inBrackets
			? [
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

/** Tells whether a part already marks its list with `[ ]` or `.( )`, so a field after it reads each item. */
function marksMany(node: Node): boolean {
	if (node.type === 'every' || node.type === 'where' || node.type === 'each')
		return true;
	if (node.type === 'field') return marksMany(node.object);
	return false;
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
				: FUNCTIONS.filter((f) => !takesList(f) && accepts(f, item.kind));
		return [...fieldItems(item), ...member(lists), ...member(each)];
	}
	if (s.kind === 'record')
		return [
			...fieldItems(s),
			...member(FUNCTIONS.filter((f) => f.takes.includes('value')))
		];
	return member(FUNCTIONS.filter((f) => !onlyLists(f) && accepts(f, s.kind)));
}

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
