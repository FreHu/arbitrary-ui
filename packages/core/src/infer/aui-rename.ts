// Follows a column renamed in the data through its aui file: the keys that name the column, the
// table's options that name it (what it groups by, sorts by, charts), and the formulas that read it.
// Without it a rename in the file leaves the column's label, format and totals on a name no column
// has. A markdown block renamed in its fence (` ```csv #sales `) is followed the same way, through the
// keys that name it. The file's text is kept: only the names change, where they are written.
import { parseTree, visit, type Node as JsonNode } from 'jsonc-parser';
import { matchingKeys, parsePattern, type AuiOptions, type Path } from './aui';
import { nameInFormula } from './formula/names';
import { parseFormula, type Node } from './formula/syntax';
import { stringify } from './json';

/** Holds one replacement in a text, by where it goes. */
interface Change {
	start: number;
	end: number;
	by: string;
}

const applied = (text: string, changes: Change[]) =>
	[...changes]
		.sort((a, b) => b.start - a.start)
		.reduce((out, c) => out.slice(0, c.start) + c.by + out.slice(c.end), text);

/**
 * Renames a field of the table's items in a formula: where the formula reads it on its own
 * (`price * qty`) or through `row` (`row.price`), not a field of the same name inside a list's
 * brackets, which is the list item's. The rest of the formula stays as written.
 */
export function renameFieldInFormula(
	formula: string,
	from: string,
	to: string
): string {
	const changes: Change[] = [];
	const written = nameInFormula(to);
	const walk = (n: Node, ofItem: boolean) => {
		switch (n.type) {
			case 'name':
				if (!ofItem && n.name === from)
					changes.push({ start: n.start, end: n.end, by: written });
				return;
			case 'field':
				if (
					n.object.type === 'name'
					&& n.object.name === 'row'
					&& !n.object.quoted
					&& n.name === from
				)
					changes.push({ start: n.nameStart, end: n.end, by: written });
				else walk(n.object, ofItem);
				return;
			case 'list':
				for (const item of n.items) walk(item, ofItem);
				return;
			case 'call':
				for (const arg of n.args) walk(arg, ofItem);
				return;
			case 'index':
			case 'every':
				walk(n.object, ofItem);
				return;
			case 'where':
				walk(n.object, ofItem);
				walk(n.condition, true);
				return;
			case 'each':
				walk(n.object, ofItem);
				walk(n.body, true);
				return;
			case 'unary':
				walk(n.operand, ofItem);
				return;
			case 'binary':
				walk(n.left, ofItem);
				walk(n.right, ofItem);
				return;
			case 'ternary':
				walk(n.test, ofItem);
				walk(n.then, ofItem);
				walk(n.otherwise, ofItem);
				return;
			default:
		}
	};
	walk(parseFormula(formula).node, false);
	return applied(formula, changes);
}

/** Lists the options of a table whose value is a column's name. */
const NAMES_COLUMN = new Set([
	'groupBy',
	'tree',
	'split',
	'title',
	'badge',
	'weekHours'
]);
/** Lists the options that hold a column's name under a field: `{ "by": "amount" }`. */
const NAMED_UNDER: Record<string, string> = {
	sort: 'by',
	measure: 'column',
	compare: 'by'
};

const properties = (object: JsonNode | undefined) =>
	object?.type === 'object'
		? (object.children ?? []).flatMap((p) =>
				p.children?.length === 2
					? [{ key: p.children[0], value: p.children[1] }]
					: []
			)
		: [];

/** Gives a pattern that names `from` (`price`, `$[].price`, `$.orders[]["unit price"]`) the name `to` instead; undefined for any other. */
function renamedPattern(
	pattern: string,
	from: string,
	to: string
): string | undefined {
	if (pattern.trim() === from) return to;
	const segments = parsePattern(pattern);
	if (!segments || segments.length < 2 || segments.at(-1) !== from)
		return undefined;
	const plain = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(to);
	const last = plain ? `.${to}` : `[${stringify(to)}]`;
	const quoted = [`[${stringify(from)}]`, `['${from}']`].find((q) =>
		pattern.trimEnd().endsWith(q)
	);
	const dotted = `.${from}`;
	let stem: string | undefined;
	if (quoted) stem = pattern.trimEnd().slice(0, -quoted.length);
	else if (pattern.trimEnd().endsWith(dotted))
		stem = pattern.trimEnd().slice(0, -dotted.length);
	if (stem === undefined) return undefined;
	const renamed = stem + last;
	// As the reader takes it: the same place, under the new name.
	const read = parsePattern(renamed);
	return read?.length === segments.length && read.at(-1) === to
		? renamed
		: undefined;
}

/**
 * Lists the aui file's keys, each with its options, for a rename from `from` to `to`; undefined where
 * there is nothing to rename: text that isn't a JSON object, or a name that stays.
 */
function renamable(text: string, from: string, to: string) {
	const root = parseTree(text, [], { allowTrailingComma: true });
	return root?.type === 'object' && from !== to ? properties(root) : undefined;
}

/** Writes `name` as a pattern's next segment: `.sales`, or `["by-month"]` where a dot can't take it. */
const segment = (name: string) =>
	/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) ? `.${name}` : `[${stringify(name)}]`;

/**
 * Gives `pattern` with the markdown block it names by `from` (`$.blocks.sales.city`) named `to`
 * instead, the rest as written; undefined where it names no block by `from`.
 */
function renamedBlockPattern(
	pattern: string,
	from: string,
	to: string
): string | undefined {
	const segments = parsePattern(pattern);
	if (segments?.[0] !== 'blocks' || segments[1] !== from) return undefined;
	const written = pattern.trim();
	const head = /^\$\s*(?:\.blocks|\[\s*(["'])blocks\1\s*\])/.exec(written);
	if (!head) return undefined;
	return renamedAfter(written, head[0], from, to);
}

/** Gives `written` with the segment `from` right after `head`, how it starts, named `to`; undefined where it isn't there. */
function renamedAfter(
	written: string,
	head: string,
	from: string,
	to: string
): string | undefined {
	const after = written.slice(head.length);
	const name = [`.${from}`, `[${stringify(from)}]`, `['${from}']`].find((n) =>
		after.startsWith(n)
	);
	if (!name) return undefined;
	const renamed = head + segment(to) + after.slice(name.length);
	// As the reader takes it: the same place, under the new name.
	const place = (pattern: string) => parsePattern(pattern) ?? [];
	const at = place(head).length;
	const now = place(renamed);
	return now.length === place(written).length && now[at] === to
		? renamed
		: undefined;
}

/**
 * Follows a markdown block renamed in its fence (` ```csv #sales ` → `#orders`) through the aui file:
 * each key that names it (`$.blocks.sales`, `$.blocks.sales.city`) names it by the new name. A key
 * under the new name already there is left as it is, the old one too. Text that isn't a JSON object
 * comes back as it was.
 */
export const renameBlockInAui = (text: string, from: string, to: string) =>
	renameKeysInAui(text, from, to, renamedBlockPattern);

/**
 * Follows a side of a comparison renamed through the comparison's aui file: each key that starts at it
 * (`$["Pasted 1"].sub`) starts at the new name, so a mask on it goes on hiding what it hid.
 */
export const renameSideInAui = (text: string, from: string, to: string) =>
	renameKeysInAui(text, from, to, (pattern) => {
		const written = pattern.trim();
		return written.startsWith('$') && parsePattern(written)?.[0] === from
			? renamedAfter(written, '$', from, to)
			: undefined;
	});

/**
 * Lists the keys the root object of a JSON text holds itself, with where each is written, as far as the
 * text reads: half-typed JSON has them too. The text is only scanned, as a comparison may be large.
 */
export function rootKeysIn(text: string) {
	const keys: { key: string; start: number; end: number }[] = [];
	let depth = 0;
	const down = () => void depth++;
	const up = () => void depth--;
	visit(text, {
		onObjectBegin: down,
		onObjectEnd: up,
		onArrayBegin: down,
		onArrayEnd: up,
		onObjectProperty: (key, offset, length) => {
			if (depth === 1) keys.push({ key, start: offset, end: offset + length });
		}
	});
	return keys;
}

/**
 * Renames a side of a comparison in the comparison's text as it stands: the key of the root object, the
 * rest as written. A text that lacks the key comes back as it was.
 */
export const renameSideInText = (text: string, from: string, to: string) =>
	applied(
		text,
		rootKeysIn(text)
			.filter((k) => k.key === from)
			.map(({ start, end }) => ({ start, end, by: stringify(to) }))
	);

/** Renames the keys of an aui file's text that `renamed` gives another pattern for. */
function renameKeysInAui(
	text: string,
	from: string,
	to: string,
	renamedKey: typeof renamedBlockPattern
): string {
	const all = renamable(text, from, to);
	if (!all) return text;
	const keys = new Set(all.map((p) => String(p.key.value)));
	const r: Renaming = { from, to, changes: [] };
	for (const { key } of all) {
		const renamed = renamedKey(String(key.value), from, to);
		if (renamed !== undefined && !keys.has(renamed)) replace(r, key, renamed);
	}
	return applied(text, r.changes);
}

/**
 * Holds a name changed in a data file that the aui file's keys and options may give: a table's
 * column, or a markdown file's block by its fence's name.
 */
export type Renamed =
	| { kind: 'column'; table: Path; from: string; to: string }
	| { kind: 'block'; from: string; to: string };

/** Follows a rename through the aui file `text`: renameColumnInAui or renameBlockInAui. */
export const renamedInAui = (text: string, r: Renamed): string =>
	r.kind === 'column'
		? renameColumnInAui(text, r.table, r.from, r.to)
		: renameBlockInAui(text, r.from, r.to);

/** Holds what a rename goes by, and where its changes to the text are gathered. */
interface Renaming {
	from: string;
	to: string;
	changes: Change[];
}

/** Replaces a JSON text with `by`. */
const replace = (r: Renaming, node: JsonNode, by: string) =>
	r.changes.push({
		start: node.offset,
		end: node.offset + node.length,
		by: stringify(by)
	});

/** Renames a text that is the column's name. */
const rename = (r: Renaming, node: JsonNode | undefined) => {
	if (node?.type === 'string' && node.value === r.from) replace(r, node, r.to);
};

/** Finds the value of an object's field. */
const under = (object: JsonNode, field: string) =>
	properties(object).find((p) => p.key.value === field)?.value;

/** Renames the column in a formula written as a JSON string; anything else stays. */
function renameInFormula(r: Renaming, formula: JsonNode) {
	if (formula.type !== 'string') return;
	const was = String(formula.value);
	const now = renameFieldInFormula(was, r.from, r.to);
	if (now !== was) replace(r, formula, now);
}

/** Renames the column in the formulas of a table's `compute` or `check`, and in a check's own key: it sits on the column it checks. */
function renameInFormulas(r: Renaming, formulas: JsonNode, checks: boolean) {
	for (const formula of properties(formulas)) {
		if (checks) rename(r, formula.key);
		renameInFormula(r, formula.value);
	}
}

/** Renames the column in one option of a key: `ofTable`, the key is the table's, whose options name its columns. */
function renameInOption(
	r: Renaming,
	name: string,
	value: JsonNode,
	ofTable: boolean
) {
	if (name === 'link') renameInFormula(r, value);
	if (name === 'convert') rename(r, under(value, 'rate'));
	if (!ofTable) return;
	if (NAMES_COLUMN.has(name)) rename(r, value);
	else if (name === 'columns')
		for (const item of value.children ?? []) rename(r, item);
	else if (name === 'compute' || name === 'check')
		renameInFormulas(r, value, name === 'check');
	else if (Object.hasOwn(NAMED_UNDER, name)) {
		// Written short, the name itself; else under its field. A list (a sort's columns in turn)
		// holds either, each item.
		const items = value.type === 'array' ? (value.children ?? []) : [value];
		for (const item of items) {
			rename(r, item);
			rename(r, under(item, NAMED_UNDER[name]));
		}
	}
}

/**
 * Renames column `from` of the table at `table` to `to` in an aui file's text, and returns the text:
 * - the keys that name the column, by its name or by a path that ends in it;
 * - the table's options that name it: `groupBy`, `sort`, `columns`, `measure` and the like;
 * - the formulas of `compute`, `check` and `link` that read it, and a check on it.
 * A key under the new name already there is left as it is, the old one too. Text that isn't a JSON
 * object comes back as it was.
 */
export function renameColumnInAui(
	text: string,
	table: Path,
	from: string,
	to: string
): string {
	const all = renamable(text, from, to);
	if (!all) return text;
	const keyed: AuiOptions = {};
	for (const p of all) keyed[String(p.key.value)] = {};
	const tableKeys = new Set(matchingKeys(keyed, table));
	const r: Renaming = { from, to, changes: [] };
	for (const { key, value } of all) {
		const pattern = String(key.value);
		const renamed = renamedPattern(pattern, from, to);
		if (renamed !== undefined && !Object.hasOwn(keyed, renamed))
			replace(r, key, renamed);
		for (const option of properties(value))
			renameInOption(
				r,
				String(option.key.value),
				option.value,
				tableKeys.has(pattern)
			);
	}
	return applied(text, r.changes);
}
