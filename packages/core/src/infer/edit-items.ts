// Adds an item to a JSON file's list of objects and deletes one, in the file or in a markdown file's block of
// JSON. Only the item's characters change (json-layout.ts works out which), and the text is read again to prove
// that the list gained or lost that item and nothing else did.
import type { Path } from './aui';
import { inFence, withChanges, type TextEdit } from './edit';
import { isPlainObject, valueAt } from './guards';
import { itemAdded, itemRemoved, type Change } from './json-layout';
import type { TextFormat } from './locate';
import { fenceCode } from './markdown';
import { parseResponse } from './wire';

/** Tells whether `path` is in JSON: in a file of it, or in a markdown file's block of it. */
export const inJson = (text: string, path: Path, format: TextFormat) =>
	format === 'json'
	|| (format === 'markdown'
		&& path[0] === 'blocks'
		&& path[2] === 'value'
		&& fenceCode(text, Number(path[1]))?.format === 'json');

/** Tells whether a value is a list of objects, some of its items null at most. */
export const isObjectList = (list: unknown): list is unknown[] =>
	Array.isArray(list)
	&& list.some(isPlainObject)
	&& list.every((v) => v === null || isPlainObject(v));

/**
 * Names the field a new item of `list` is started with: the first its items have that holds no list or object in
 * any of them. Undefined where there is none, or the value is no list of objects: an empty one says nothing
 * about its fields.
 */
export function newItemField(list: unknown): string | undefined {
	if (!isObjectList(list)) return undefined;
	const plain = new Map<string, boolean>();
	for (const item of list)
		for (const [k, v] of Object.entries(item ?? {}))
			plain.set(
				k,
				(plain.get(k) ?? true) && (typeof v !== 'object' || v === null)
			);
	return [...plain].find(([, is]) => is)?.[0];
}

/** Tells whether two values read from a text are the same, fields in the same order. */
function same(a: unknown, b: unknown): boolean {
	if (Array.isArray(a) && Array.isArray(b))
		return a.length === b.length && a.every((v, i) => same(v, b[i]));
	if (!isPlainObject(a) || !isPlainObject(b)) return Object.is(a, b);
	const [ka, kb] = [Object.keys(a), Object.keys(b)];
	return (
		ka.length === kb.length
		&& ka.every((k, i) => k === kb[i] && same(a[k], b[k]))
	);
}

/** Tells whether two documents are the same but for the value at `path`, where `there` tells of the two. */
function sameBut(
	a: unknown,
	b: unknown,
	path: Path,
	there: (a: unknown, b: unknown) => boolean
): boolean {
	if (!path.length) return there(a, b);
	const [key, ...rest] = path;
	const inside = (x: unknown, y: unknown) => sameBut(x, y, rest, there);
	if (Array.isArray(a) && Array.isArray(b))
		return (
			a.length === b.length
			&& a.every((v, i) => (i === key ? inside(v, b[i]) : same(v, b[i])))
		);
	if (!isPlainObject(a) || !isPlainObject(b)) return false;
	const [ka, kb] = [Object.keys(a), Object.keys(b)];
	return (
		ka.length === kb.length
		&& ka.every(
			(k, i) =>
				k === kb[i] && (k === key ? inside(a[k], b[k]) : same(a[k], b[k]))
		)
	);
}

/** Changes the list at `list`; refused where the text then reads as anything but what `reads` says of it. */
function onList(
	text: string,
	list: Path,
	format: TextFormat,
	change: (text: string, list: Path) => Change[] | undefined,
	reads: (before: unknown[], after: unknown[]) => boolean
): TextEdit {
	if (!inJson(text, list, format)) return { refused: 'format' };
	if (format === 'markdown')
		return inFence(text, Number(list[1]), (code, inner) =>
			onList(code, list.slice(3), inner, change, reads)
		);
	const read = (text: string) => parseResponse(text, 'list.json').value;
	try {
		const before = read(text);
		const changes = isObjectList(valueAt(before, list)) && change(text, list);
		if (!changes) return { refused: 'place' };
		const edit = withChanges(text, changes);
		const proven =
			edit.text !== undefined
			&& sameBut(
				before,
				read(edit.text),
				list,
				(a, b) => Array.isArray(a) && Array.isArray(b) && reads(a, b)
			);
		return proven ? edit : { refused: 'broke' };
	} catch {
		return { refused: 'broke' };
	}
}

/** Adds an item that holds `to` under `key`, and nothing else, as the last of the list of objects at `list`. */
export const addItem = (
	text: string,
	list: Path,
	key: string,
	to: string,
	format: TextFormat
): TextEdit =>
	onList(
		text,
		list,
		format,
		(t, at) => itemAdded(t, at, key, to),
		(before, after) => {
			const made = after.at(-1);
			return (
				same(before, after.slice(0, -1))
				&& after.length === before.length + 1
				&& isPlainObject(made)
				&& Object.keys(made).length === 1
				&& Object.hasOwn(made, key)
			);
		}
	);

/** Deletes the item at `item` (`['orders', 3]`) from its list of objects, with its comma. */
export function deleteItem(
	text: string,
	item: Path,
	format: TextFormat
): TextEdit {
	const i = item.at(-1);
	if (typeof i !== 'number') return { refused: 'place' };
	return onList(
		text,
		item.slice(0, -1),
		format,
		(t, at) => itemRemoved(t, [...at, i]),
		(before, after) => same(before.toSpliced(i, 1), after)
	);
}
