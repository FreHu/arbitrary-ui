// Works out where a JSON text takes one more item or field, or loses an item, and how its neighbors write
// theirs: the line breaks and spaces between them, the commas, the comments beside them. Gives the characters
// to change and changes nothing itself: edit.ts and edit-items.ts write them and prove the result.
import type { Node as JsonNode } from 'jsonc-parser';
import type { Path } from './aui';
import { JSON_NUMBER, stringify } from './json';
import { jsonNodeAt, type JsonFormat, type TextRange } from './locate';

/** Holds one replacement in a text, by where it goes. */
export interface Change extends TextRange {
	by: string;
}

/** Tells whether a text is written bare in a JSON file: a number, true, false or null. */
export const isJsonBare = (s: string) =>
	JSON_NUMBER.test(s) || /^(?:true|false|null)$/.test(s);

/** Matches spaces and comments. */
const TRIVIA = /(?:\s|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)*/y;
/** Matches the comments that go on on the same line, with the spaces before them. */
const COMMENTS_BESIDE = /(?:[ \t]*(?:\/\/[^\r\n]*|\/\*(?:(?!\*\/).)*\*\/))*/y;
/** Matches those between the marks of one: they stand by the item right before them, whatever shares its line. */
const BLOCKS_BESIDE = /(?:[ \t]*\/\*(?:(?!\*\/).)*\*\/)*/y;
const SPACES = /\s*/y;

/** Gives the place past what `what` matches at `at`. */
function past(text: string, at: number, what: RegExp): number {
	what.lastIndex = at;
	return at + (what.exec(text)?.[0].length ?? 0);
}

/** Gives the place where the spaces that end at `at` start. */
function spacesBefore(text: string, at: number): number {
	while (at > 0 && /\s/.test(text[at - 1])) at--;
	return at;
}

const endOf = (n: JsonNode) => n.offset + n.length;
const hasBreak = (s: string) => s.includes('\n');
const breaks = (s: string) => s.split('\n').length;

/** Finds the comma after the item or field `n`; undefined where none follows. */
function commaAfter(text: string, n: JsonNode): number | undefined {
	const at = past(text, endOf(n), TRIVIA);
	return text[at] === ',' ? at : undefined;
}

/** Starts a new line as the one at `at` starts: the text's line break, the line's indent. */
function newLine(text: string, at: number): string {
	const start = text.lastIndexOf('\n', at - 1) + 1;
	const indent = /^[ \t]*/.exec(text.slice(start, at))![0];
	return (/\r?\n/.exec(text)?.[0] ?? '\n') + indent;
}

/** Gives the spaces the text writes from `start` to `end`, without the comments among them. */
function spacing(text: string, start: number, end: number): string {
	const between = text.slice(start, end);
	if (!between.trim()) return between;
	return hasBreak(between) ? newLine(text, end) : ' ';
}

/** Tells whether what is written up to `end`, from `start` on nothing but spaces and comments, ends in a `//` comment. */
const inLineComment = (text: string, start: number, end: number) =>
	/(?:^|[^*])\/\/[^\r\n]*$/.test(
		text.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, '')
	);

/** Holds what stands between two items or fields, on each side of their comma. */
interface Joint {
	before: string;
	after: string;
}

/** Reads how the text parts two neighbors. */
function jointOf(text: string, a: JsonNode, b: JsonNode): Joint {
	const comma = commaAfter(text, a);
	if (comma === undefined) return { before: '', after: ' ' };
	const before = spacing(text, endOf(a), comma);
	return {
		// A space where only a comment stood says nothing about the comma.
		before:
			before === text.slice(endOf(a), comma) || hasBreak(before) ? before : '',
		after: spacing(text, comma + 1, b.offset)
	};
}

/** Writes `by` into the text after child `k` of the list or object `parent`, parted as `joint` says. */
function insertedAfter(
	text: string,
	parent: JsonNode,
	k: number,
	{ before, after }: Joint,
	by: string
): Change[] {
	const n = parent.children![k];
	const comma = commaAfter(text, n);
	const end = endOf(n);
	const at = (place: number, by: string) => ({ start: place, end: place, by });
	// After a `//` comment only a new line is text again.
	const parted = (from: number, to: number) =>
		!hasBreak(after) && inLineComment(text, from, to)
			? newLine(text, n.offset)
			: after;
	// A comma that starts a line, or none yet: what is new brings its own.
	if (comma === undefined || hasBreak(before)) {
		const beside = past(text, end, COMMENTS_BESIDE);
		const gap = parted(end, beside);
		return hasBreak(before) || beside === end
			? [at(beside, `${before},${gap}${by}`)]
			: [at(end, `${before},`), at(beside, gap + by)];
	}
	// Past the comments on the line, unless what follows them there is the next one's.
	const beside = past(text, comma + 1, COMMENTS_BESIDE);
	const place =
		k === parent.children!.length - 1 || /[\r\n]/.test(text[beside] ?? '\n')
			? beside
			: comma + 1;
	return [at(place, `${parted(comma + 1, place)}${by},`)];
}

/** Reads a field's name. */
const nameOf = (field: JsonNode) => String(field.children?.[0]?.value);

/** Finds the value an object holds under `key`: the last one, where the key is written twice. */
const valueIn = (object: JsonNode, key: string) =>
	object.type === 'object'
		? object.children?.findLast((f) => nameOf(f) === key)?.children?.[1]
		: undefined;

/** Reads what stands between a field's name and its value. */
function colonOf(text: string, field: JsonNode | undefined): string {
	const [name, value] = field?.children ?? [];
	const between = value && text.slice(endOf(name), value.offset);
	return between && /^\s*:\s*$/.test(between) ? between : ': ';
}

/**
 * Writes `to` as a value: a number, true, false and null bare, anything else as text. In a list whose other
 * items hold only texts under `key`, everything is text: a postal code of digits stays one.
 */
export function jsonScalar(
	to: string,
	list?: JsonNode,
	key?: string | number
): string {
	const bare = to.trim();
	if (!isJsonBare(bare)) return stringify(to);
	if (list?.type !== 'array' || typeof key !== 'string') return bare;
	let texts = false;
	for (const item of list.children ?? []) {
		const value = valueIn(item, key);
		if (!value || value.type === 'null') continue;
		if (value.type !== 'string') return bare;
		texts = true;
	}
	return texts ? stringify(to) : bare;
}

/** Finds the list the object that holds `path` is an item of; undefined where it is in none. */
export function listAround(
	text: string,
	path: Path,
	format?: JsonFormat
): JsonNode | undefined {
	const list =
		path.length < 2 ? undefined : jsonNodeAt(text, path.slice(0, -2), format);
	return list?.type === 'array' ? list : undefined;
}

/** Finds the item nearest to item `i` that has a field `key`, the one before it first. */
function neighborWith(
	{ children = [] }: JsonNode,
	i: number,
	key: string
): JsonNode | undefined {
	for (let by = 1; by < children.length; by++)
		for (const n of [children[i - by], children[i + by]])
			if (n && valueIn(n, key)) return n;
	return undefined;
}

/**
 * Writes a field the object at `path`'s end lacks. In a list's item it goes where the nearest item that has it
 * has it, after the same fields; elsewhere after the others. Undefined where no object is there to take it.
 */
export function fieldAdded(
	text: string,
	path: Path,
	to: string,
	format?: JsonFormat
): Change[] | undefined {
	const key = path.at(-1);
	const object = jsonNodeAt(text, path.slice(0, -1), format);
	if (typeof key !== 'string' || object?.type !== 'object') return undefined;
	const list = listAround(text, path, format);
	const { children: fields = [] } = object;
	const by = `${stringify(key)}${colonOf(text, fields[0])}${jsonScalar(to, list, key)}`;
	// An object with no fields: the one field, a space each side of it.
	if (!fields.length)
		return [
			{ start: object.offset + 1, end: endOf(object) - 1, by: ` ${by} ` }
		];
	const like = list && neighborWith(list, Number(path.at(-2)), key);
	let after = fields.length - 1;
	if (like) {
		const names = like.children!.map(nameOf);
		const earlier = new Set(names.slice(0, names.lastIndexOf(key)));
		const later = new Set(names.slice(names.lastIndexOf(key) + 1));
		after = fields.findLastIndex((f) => earlier.has(nameOf(f)));
		// None of those before it: ahead of the first that comes after it.
		if (after < 0) {
			const next = fields.findIndex((f) => later.has(nameOf(f)));
			after = next < 0 ? fields.length - 1 : next - 1;
		}
	}
	const joint = fieldJoint(text, object, Math.max(after, 0), like);
	if (after >= 0) return insertedAfter(text, object, after, joint, by);
	const { offset } = fields[0];
	return [
		{ start: offset, end: offset, by: `${by}${joint.before},${joint.after}` }
	];
}

/** Reads how an object parts its fields around field `k`: by its own, else by those of `like`, an item beside it. */
function fieldJoint(
	text: string,
	object: JsonNode,
	k: number,
	like: JsonNode | undefined
): Joint {
	const fields = object.children!;
	if (fields.length > 1) {
		const second = Math.max(k, 1);
		return jointOf(text, fields[second - 1], fields[second]);
	}
	const open = spacing(text, object.offset + 1, fields[0].offset);
	if (hasBreak(open)) return { before: '', after: open };
	const [a, b] = like?.children ?? [];
	const theirs = a && b && jointOf(text, a, b);
	if (theirs && !hasBreak(theirs.before + theirs.after)) return theirs;
	return { before: '', after: /\s$/.test(colonOf(text, fields[0])) ? ' ' : '' };
}

/** Writes an object of one field as `like` is written: on one line or several, its spaces, a comma after its last field. */
function itemLike(
	text: string,
	like: JsonNode,
	key: string,
	value: string
): string {
	const fields = like.children!;
	const last = fields.at(-1)!;
	const comma = commaAfter(text, last);
	const open = spacing(text, like.offset + 1, fields[0].offset);
	const close = spacing(
		text,
		comma === undefined ? endOf(last) : comma + 1,
		endOf(like) - 1
	);
	const colon = colonOf(text, fields[0]);
	return `{${open}${stringify(key)}${colon}${value}${comma === undefined ? '' : ','}${close}}`;
}

/**
 * Writes an item that holds `to` under `key` alone, as the last of the list at `list`, laid out as the last object in
 * it is. Undefined where the text has no such list, or none of its items has a field to go by.
 */
export function itemAdded(
	text: string,
	list: Path,
	key: string,
	to: string
): Change[] | undefined {
	const node = jsonNodeAt(text, list);
	if (node?.type !== 'array') return undefined;
	const items = node.children ?? [];
	const like = items.findLast((n) => n.type === 'object' && n.children?.length);
	if (!like) return undefined;
	const by = itemLike(text, like, key, jsonScalar(to, node, key));
	const [last, before] = [items.at(-1)!, items.at(-2)];
	let joint: Joint;
	if (before) joint = jointOf(text, before, last);
	else {
		const open = spacing(text, node.offset + 1, last.offset);
		const spaced = /\s$/.test(colonOf(text, like.children![0]));
		joint = { before: '', after: open || (spaced ? ' ' : '') };
	}
	return insertedAfter(text, node, items.length - 1, joint, by);
}

/**
 * Takes the item at `item` out of its list with its comma, and with the comments after it on its line. Comments on
 * lines of their own stay: they may head several items. Undefined where the text has no such item.
 */
export function itemRemoved(text: string, item: Path): Change[] | undefined {
	const list = jsonNodeAt(text, item.slice(0, -1));
	const k = item.at(-1);
	if (list?.type !== 'array' || typeof k !== 'number') return undefined;
	const items = list.children ?? [];
	const n = items[k];
	if (!n) return undefined;
	const [previous, last] = [items[k - 1], k === items.length - 1];
	const from = previous ? endOf(previous) : list.offset + 1;
	// A `//` comment after several items on a line is about them all.
	const alone = !previous || hasBreak(text.slice(from, n.offset));
	const beside = alone ? COMMENTS_BESIDE : BLOCKS_BESIDE;
	const comma = commaAfter(text, n);
	let end = past(text, endOf(n), beside);
	if (comma !== undefined) {
		// Someone's comment between the item and its comma: only the two go.
		if (text.slice(end, comma).trim())
			return [
				{ start: n.offset, end, by: '' },
				{ start: comma, end: comma + 1, by: '' }
			];
		end = past(text, comma + 1, beside);
		// Followed by an item on the same line, the comments are that one's.
		if (!last && !/[\r\n]/.test(text[past(text, end, /[ \t]*/y)] ?? '\n'))
			end = comma + 1;
	}
	const lead = spacesBefore(text, n.offset);
	const rest = past(text, end, SPACES);
	const [ahead, behind] = [text.slice(lead, n.offset), text.slice(end, rest)];
	if (!last)
		// Of the spaces on its two sides, those with more line breaks stay: they part more than this item.
		return breaks(behind) > breaks(ahead)
			? [{ start: lead, end, by: '' }]
			: [{ start: n.offset, end: rest, by: '' }];
	const inside = { start: list.offset + 1, end: endOf(list) - 1 };
	if (!previous && lead === inside.start && rest === inside.end)
		return [{ ...inside, by: '' }];
	/** Gives where to cut from, `at` or the spaces before it: a `//` comment before them needs its line break. */
	const cut = (at: number) => {
		const spaces = spacesBefore(text, at);
		return !hasBreak(behind) && inLineComment(text, from, spaces) ? at : spaces;
	};
	const own = { start: cut(n.offset), end, by: '' };
	const parting =
		previous && comma === undefined ? commaAfter(text, previous) : undefined;
	return parting === undefined
		? [own]
		: [{ start: cut(parting), end: parting + 1, by: '' }, own];
}

/** Makes changes in a text that lie apart. */
const withMade = (text: string, changes: Change[]) =>
	[...changes]
		.sort((a, b) => b.start - a.start || b.end - a.end)
		.reduce((s, c) => s.slice(0, c.start) + c.by + s.slice(c.end), text);

/**
 * Writes `numbers` as the items of the list at `path`, which has some: those before and after what changed stay as they
 * are, a changed one takes its place, and one more or less is parted as its neighbors are.
 */
export function numbersWritten(
	text: string,
	path: Path,
	numbers: string[]
): string {
	const itemsOf = (s: string) => jsonNodeAt(s, path)!.children!;
	const was = itemsOf(text).map((n) => text.slice(n.offset, endOf(n)));
	const least = Math.min(was.length, numbers.length);
	let first = 0;
	while (first < least && was[first] === numbers[first]) first++;
	let last = 0;
	while (last < least - first && was.at(-1 - last) === numbers.at(-1 - last))
		last++;
	// The numbers from here on are too many, or are missing.
	const rest = least - last;
	let now = withMade(
		text,
		itemsOf(text)
			.slice(first, rest)
			.map((n, i) => ({
				start: n.offset,
				end: endOf(n),
				by: numbers[first + i]
			}))
	);
	for (let k = was.length - last - 1; k >= rest; k--)
		now = withMade(now, itemRemoved(now, [...path, k])!);
	const more = numbers.slice(rest, numbers.length - last);
	if (!more.length) return now;
	const list = jsonNodeAt(now, path)!;
	const items = list.children!;
	let joint: Joint = { before: '', after: ' ' };
	if (items.length > 1) {
		const k = Math.max(rest - 1, 1);
		joint = jointOf(now, items[k - 1], items[k]);
	} else {
		const open = spacing(now, list.offset + 1, items[0].offset);
		if (hasBreak(open)) joint = { before: '', after: open };
	}
	const comma = `${joint.before},${joint.after}`;
	const by = more.join(comma);
	const { offset } = items[0];
	return withMade(
		now,
		rest
			? insertedAfter(now, list, rest - 1, joint, by)
			: [{ start: offset, end: offset, by: by + comma }]
	);
}
