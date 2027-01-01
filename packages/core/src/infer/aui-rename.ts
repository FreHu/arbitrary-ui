// Follows a column renamed in the data through its aui file: the keys that name the column, the
// table's options that name it (what it groups by, sorts by, charts), and the formulas that read it.
// Without it a rename in the file leaves the column's label, format and totals on a name no column
// has. Another table's options stay: a key that is theirs too is kept, and the column gets one of its own. A markdown block renamed in its fence (` ```csv #sales `) is followed the same way, through the
// keys that name it. The file's text is kept: only the names change, where they are written.
import {
	applyEdits,
	getNodeValue,
	modify,
	parse,
	parseTree,
	visit,
	type Node as JsonNode
} from 'jsonc-parser';
import {
	EACH,
	matches,
	nameAt,
	parsePattern,
	pathPattern,
	resolveOptions,
	type AuiOptions,
	type FieldOptions,
	type Path
} from './aui';
import { editAui, type AuiEdit } from './aui-edit';
import { isPlainObject } from './guards';
import { nameInFormula } from './formula/names';
import { parseFormula, type Node } from './formula/syntax';
import { stringify } from './json';
import { setOwn } from './record';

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
	| ColumnRenamed
	| { kind: 'block'; from: string; to: string };

/** Holds a column's rename, with what of the document its options go by (columnRenamed). */
export interface ColumnRenamed {
	kind: 'column';
	table: Path;
	/** Lists the names options reach the table's markdown block by, besides its place; empty for any other table. */
	names: readonly string[];
	/** Tells that the old name is, or may be, used elsewhere in the document too. */
	others: boolean;
	/** Tells that another part of the document already has a field of the new name. */
	taken: boolean;
	from: string;
	to: string;
}

/** Holds an aui file's text after a rename; `kept` where an old key stays beside the column's new one. */
export interface RenameFollowed {
	text: string;
	kept: boolean;
}

/** Follows a rename through the aui file `text`. */
export const followRename = (text: string, r: Renamed): RenameFollowed =>
	r.kind === 'column'
		? renameColumnInAui(text, r)
		: { text: renameBlockInAui(text, r.from, r.to), kept: false };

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

/** Holds a key of an aui file as a rename reads it: what it reaches in the table renamed. */
interface Reach {
	/** Holds its path, a block's name turned into its place; undefined for a bare name. */
	segments: string[] | undefined;
	/** Tells that it names the table. */
	table: boolean;
	/** Names the column it is for, `*` for each; undefined for none. A bare name may be the table's as well. */
	column: string | undefined;
	/** Tells that it may reach another table as well. */
	wide: boolean;
}

/** Says what of the table `r` is of the key `pattern` reaches. */
function reachOf(pattern: string, { table, names }: ColumnRenamed): Reach {
	const segments = parsePattern(pattern);
	if (!segments) {
		const name = pattern.trim();
		return {
			segments,
			// A markdown file's block is none: no bare name reaches it.
			table: nameAt(table, [[]]) === name,
			column: name,
			wide: true
		};
	}
	if (segments[0] === 'blocks' && names.includes(segments[1])) {
		const field = String(table[2]);
		const rest = segments.slice(segments[2] === field ? 3 : 2);
		segments.splice(
			0,
			segments.length,
			'blocks',
			String(table[1]),
			field,
			...rest
		);
	}
	const above = segments.slice(0, table.length);
	const depth = segments.length - table.length;
	const reaches = matches(above, table);
	return {
		segments,
		table: reaches && depth === 0,
		column: reaches && depth === 2 ? segments.at(-1) : undefined,
		wide: above.includes('*')
	};
}

/** Reads an aui file's keys as options, a block's name turned into its place. */
function placedIn(
	entries: readonly { value: unknown; pattern: string; reach: Reach }[]
): AuiOptions {
	const out: AuiOptions = {};
	for (const { value, pattern, reach } of entries) {
		const key = reach.segments
			? pathPattern(reach.segments.map((s) => (s === '*' ? EACH : s)))
			: pattern.trim();
		setOwn(out, key, { ...out[key], ...(value as FieldOptions) });
	}
	return out;
}

/** Reads an aui file's keys, each with its options and what it reaches in the table of `r`. */
const reachesIn = (text: string, r: ColumnRenamed) =>
	properties(parseTree(text, [], { allowTrailingComma: true })).map(
		({ key, value }) => {
			const pattern = String(key.value);
			return {
				key,
				node: value,
				value: getNodeValue(value) as unknown,
				pattern,
				reach: reachOf(pattern, r)
			};
		}
	);

/**
 * Follows a column renamed in an aui file's text, in what is of its table:
 * - the keys that name the column, by its name or by a path that ends in it;
 * - the table's options that name it: `groupBy`, `sort`, `columns`, `measure` and the like;
 * - the formulas of `compute`, `check` and `link` that read it, and a check on it.
 * A key another table uses too stays as it is, and what it says of this table goes into a key of the table's own. From
 * a bare name, a column's goes into its new bare name, which holds when the heading a table goes by changes; into one of
 * the table's own only where another table has a column of that name. Where the new name has a key already, the two
 * become one: it gets what the old one says and it doesn't. Text that isn't a JSON object comes back as it was.
 */
function renameColumnInAui(text: string, r: ColumnRenamed): RenameFollowed {
	const { from, to, table, names } = r;
	if (!renamable(text, from, to)) return { text, kept: false };
	const all = reachesIn(text, r);
	const keys = new Set(all.map((e) => e.pattern));
	// A formula's column has a name the data doesn't.
	const others =
		r.others
		|| all.some(
			({ node, reach }) =>
				!reach.table
				&& properties(under(node, 'compute')).some((c) => c.key.value === from)
		);
	const here: Renaming = { from, to, changes: [] };
	/** Writes the key for a place in the table alone. */
	const tiedTo = (path: Path) =>
		pathPattern(names.length ? ['blocks', names[0], ...path.slice(3)] : path);
	// A bare key would reach what else has the name, or read as a path.
	const tied = r.taken || !!parsePattern(to);
	// The tied key may be one the column has already: the bare one is then added to it, not written over it.
	const byPath = all.some(
		({ reach }) =>
			reach.segments && (reach.column === from || reach.column === to)
	);
	/** Holds what keys that stay say of this table, by the place in it they say it of. */
	const own: {
		path: Path;
		bare: boolean;
		options: Record<string, unknown>;
	}[] = [];
	const kept = new Set<string>();
	/** Holds the keys that go into the one their new name has already. */
	const merged: { was: string; pattern: string; options: object }[] = [];
	/** Gives what `node` says of the table or of a column once the rename is followed, and where it changes. */
	const followed = (node: JsonNode, ofTable: boolean) => {
		const changes: Change[] = [];
		const said: Record<string, unknown> = {};
		for (const { key, value } of properties(node)) {
			const one: Renaming = { from, to, changes: [] };
			const name = String(key.value);
			renameInOption(one, name, value, ofTable);
			if (!one.changes.length) continue;
			changes.push(...one.changes);
			const { offset, length } = value;
			const within = one.changes.map(({ start, end, by }) => ({
				start: start - offset,
				end: end - offset,
				by
			}));
			setOwn(
				said,
				name,
				parse(applied(text.slice(offset, offset + length), within)) as unknown
			);
		}
		return { changes, said };
	};
	for (const { key, node, value, pattern, reach } of [...all].sort(byReach)) {
		const { table: ofTable, column, wide } = reach;
		if (!ofTable && column === undefined) continue;
		const isColumn = column === from;
		const ties = isColumn && !reach.segments && tied;
		if (!wide || (!others && !(ties && byPath))) {
			const renamed = ties
				? tiedTo([...table, EACH, to])
				: renamedPattern(pattern, from, to);
			const { changes, said } = followed(node, ofTable);
			if (isColumn && renamed !== undefined && keys.has(renamed)) {
				const options = { ...(value as object), ...said };
				merged.push({ was: pattern, pattern: renamed, options });
				continue;
			}
			if (isColumn && renamed !== undefined) replace(here, key, renamed);
			here.changes.push(...changes);
			continue;
		}
		const say = (
			path: Path,
			options: Record<string, unknown>,
			bare = false
		) => {
			if (!Object.keys(options).length) return;
			kept.add(pattern);
			own.push({ path, bare, options });
		};
		if (ofTable) say(table, followed(node, true).said);
		// A key for each column names none that a key of its own could be for.
		if (column === undefined || column === '*') continue;
		const { said } = followed(node, false);
		say(
			[...table, EACH, isColumn ? to : column],
			isColumn ? { ...(value as object), ...said } : said,
			isColumn && !reach.segments && !tied
		);
	}
	let now = applied(text, here.changes);
	for (const { was, pattern, options } of merged) {
		const has = reachesIn(now, r).find((e) => e.pattern === pattern)?.value;
		now = addOptions(now, [{ pattern, options, has }]);
		now = withoutKey(now, was);
	}
	if (!own.length) return { text: now, kept: false };
	const after = placedIn(reachesIn(now, r).filter((e) => !kept.has(e.pattern)));
	const withOwn = addOptions(
		now,
		own.map(({ path, bare, options }) => {
			const pattern = bare ? to : tiedTo(path);
			// A bare name says it all itself: a path beside it may reach nothing later.
			const has =
				bare || !path.length ? after[pattern] : resolveOptions(after, path);
			return { pattern, options, has };
		})
	);
	return { text: withOwn, kept: withOwn !== now };
}

/** Takes a key out of an aui file's text, the layout and comments around it as they were. */
function withoutKey(text: string, key: string): string {
	const at = properties(parseTree(text, [], { allowTrailingComma: true })).find(
		(p) => p.key.value === key
	);
	if (!at) return text;
	const end = at.value.offset + at.value.length;
	const comma = /^\s*,\s*/.exec(text.slice(end))?.[0];
	return comma
		? text.slice(0, at.key.offset) + text.slice(end + comma.length)
		: applyEdits(text, modify(text, [key], undefined, {}));
}

/**
 * Adds options to keys of an aui file's text, those `has` doesn't say already. Of one said twice for a key the last
 * stands.
 */
export function addOptions(
	text: string,
	added: readonly { pattern: string; options: object; has: unknown }[]
): string {
	const edits = new Map<string, AuiEdit>();
	for (const { pattern, options, has } of added)
		for (const [option, value] of Object.entries(options))
			if (!isPlainObject(has) || !Object.hasOwn(has, option))
				edits.set(stringify([pattern, option]), {
					pattern,
					option: option as keyof FieldOptions,
					value
				});
	return edits.size ? editAui(text, [...edits.values()]) : text;
}

/** Orders keys as options are laid over each other: bare names, then paths, the most exact last. */
const byReach = (a: { reach: Reach }, b: { reach: Reach }) =>
	exactness(a.reach) - exactness(b.reach);
const exactness = ({ segments }: Reach) =>
	segments ? segments.filter((s) => s !== '*').length : -1;
