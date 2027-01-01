import {
	applyEdits,
	createScanner,
	findNodeAtLocation,
	findNodeAtOffset,
	getNodePath,
	getNodeValue,
	modify,
	parse,
	parseTree,
	visit,
	type FormattingOptions,
	type Node as JsonNode,
	type ParseError
} from 'jsonc-parser';
import { isPlainObject } from './guards';
import { Token } from './formats/json-tokens';
import { uiLanguage } from '../i18n/language.svelte';
import { stringify } from './json';
import {
	entriesOf,
	entryPath,
	fileSettings,
	pathInEntry,
	ROOT_KEY
} from './file-settings';
import { keyFor, type AuiOptions, type FieldOptions } from './aui';
import { setOwn } from './record';

/** Sets one option of one options key to a value, or removes it with `undefined`. */
export interface AuiEdit {
	pattern: string;
	option: keyof FieldOptions;
	value: unknown;
	/** Holds the place in the file's `files` list of the entry to write into; unset, its top level. */
	entry?: number;
}

/** Finds where an aui file's `files` entry at `entry` starts in its text; undefined where it has none. */
export function entryOffset(text: string, entry: number): number | undefined {
	const tree = parseTree(text, [], { allowTrailingComma: true });
	return tree && findNodeAtLocation(tree, entryPath(entry))?.offset;
}

/**
 * Moves edits into `files` entries from the places those had in the aui text `was` to where `now` has
 * them: by what they match, as another program may have written an entry above them. Undefined where
 * `now` has one of them no longer.
 */
export function editsMoved(
	edits: readonly AuiEdit[],
	was: string,
	now: string
): AuiEdit[] | undefined {
	const matches = (text: string) => {
		const root: unknown = parse(text, [], { allowTrailingComma: true });
		return entriesOf(root).map((e) => stringify(fileSettings(e).match));
	};
	const before = matches(was);
	const after = matches(now);
	const moved: AuiEdit[] = [];
	for (const e of edits) {
		if (e.entry === undefined) {
			moved.push(e);
			continue;
		}
		const match = before[e.entry];
		// Of several entries that match the same files, the same one in their order.
		const nth = before.slice(0, e.entry).filter((m) => m === match).length;
		const at = after.flatMap((m, i) => (m === match ? [i] : [])).at(nth);
		if (at === undefined) return undefined;
		moved.push({ ...e, entry: at });
	}
	return moved;
}

/** Gives where an edit's keys sit in the file: its top level, or inside its `files` entry. */
const keysAt = (e: Pick<AuiEdit, 'entry'>): (string | number)[] =>
	e.entry === undefined ? [] : entryPath(e.entry);

/** Reads the file's own indentation from its first indented line; uses tabs for a new file. */
function formattingOf(text: string): FormattingOptions {
	const indent = /\n([ \t]+)\S/.exec(text)?.[1];
	if (!indent || indent.startsWith('\t'))
		return {
			insertSpaces: false,
			tabSize: 1,
			eol: '\n'
		};
	return {
		insertSpaces: true,
		tabSize: indent.length,
		eol: '\n'
	};
}

/** Tells whether aui text can take edits: empty, or a JSON object (trailing commas allowed). */
export const editableAui = (text: string): boolean => !auiUneditable(text);

/** Says why an aui file takes no edits: an offset into its text, or that it isn't laid out as one. */
export type AuiUneditable = { parseErrorAt: number } | { notObject: true };

/** Reads aui text as an editor does, trailing commas and comments allowed. */
export const readLoosely = (text: string): unknown =>
	parse(text, [], { allowTrailingComma: true });

/**
 * Says why aui text can't take edits: where it stops reading as JSON (an offset into the text), or
 * that it reads but isn't an object. Undefined when it can take them.
 */
export function auiUneditable(text: string): AuiUneditable | undefined {
	if (!text.trim()) return undefined;
	const errors: ParseError[] = [];
	const root: unknown = parse(text, errors, { allowTrailingComma: true });
	if (errors.length) return { parseErrorAt: errors[0].offset };
	return isPlainObject(root) ? undefined : { notObject: true };
}

/**
 * Finds where JSON(C) text stops reading as JSON: an offset into it, for a cursor to land on. None
 * where it reads (comments and trailing commas allowed).
 */
export function jsonErrorAt(text: string): number | undefined {
	const errors: ParseError[] = [];
	parse(text, errors, { allowTrailingComma: true });
	return errors[0]?.offset;
}

/**
 * Makes the edits in parsed options, as editAui does in their text: what the options will say once
 * the edits are saved. A key left with no options goes. Returns new options; `auiOptions` stays as
 * it was.
 */
export function withAuiEdits(
	auiOptions: AuiOptions,
	edits: readonly AuiEdit[]
): AuiOptions {
	const out: AuiOptions = { ...auiOptions };
	for (const { pattern: named, option, value } of edits) {
		const pattern = keyFor(out, named);
		const entry: Record<string, unknown> = { ...out[pattern] };
		if (value === undefined) delete entry[option];
		else entry[option] = value;
		if (Object.keys(entry).length) setOwn(out, pattern, entry);
		else delete out[pattern];
	}
	return out;
}

/**
 * Picks the key a wording is written under in `language`: the language with its region if the wording
 * has it (`pt-br`), else the language alone, added when the reader saw another language's fallback.
 */
function languageKey(keys: readonly string[], language: string): string {
	const full = language.toLowerCase();
	return keys.includes(full) ? full : full.split('-')[0];
}

/**
 * Makes the edits in the options text and returns it, the rest of it (comments, order, layout) as it was. A key
 * left with no options goes; a key edited is laid out a property per line, as aui files are,
 * unless a comment inside it would be lost. Text that isn't a JSON object is left as it is, as
 * nothing could be written into it without losing it.
 *
 * A label or a value's text the file gives per language (`{ "en": "Paid", "cs": "Zaplaceno" }`) changes
 * only in `language`, the one the reader saw it in: the other languages' stay.
 */
export function editAui(
	text: string,
	edits: readonly AuiEdit[],
	language: string = uiLanguage()
): string {
	if (!editableAui(text)) return text;
	let out = text.trim() ? text : '{}\n';
	const formattingOptions = formattingOf(out);
	const write = (path: (string | number)[], value: unknown) => {
		// What isn't there can't be taken out.
		if (value === undefined && written(path) === undefined) return;
		out = applyEdits(out, modify(out, path, value, { formattingOptions }));
	};
	const written = (path: (string | number)[]): unknown =>
		path.reduce<unknown>(
			(at, k) =>
				(isPlainObject(at) || Array.isArray(at)) && Object.hasOwn(at, k)
					? (at as Record<string | number, unknown>)[k]
					: undefined,
			parse(out, [], { allowTrailingComma: true })
		);
	/** Writes one wording at `path`: in its language alone where the file gives it per language. */
	const writeWording = (
		path: (string | number)[],
		value: string | undefined
	) => {
		const was = written(path);
		if (!isPlainObject(was)) return write(path, value);
		const lang = languageKey(Object.keys(was), language);
		write([...path, lang], value);
		const left = written(path);
		if (isPlainObject(left) && !Object.keys(left).length)
			write(path, undefined);
	};
	/** Holds each edit's key, in the spelling the file has for its place. */
	const keys = edits.map((e) => {
		const here = keysAt(e);
		const options = written(here);
		return [
			...here,
			isPlainObject(options) ? keyFor(options, e.pattern) : e.pattern
		];
	});
	for (const [i, e] of edits.entries()) {
		const key = keys[i];
		if (
			e.option === 'label'
			&& (typeof e.value === 'string' || e.value === undefined)
		)
			writeWording([...key, 'label'], e.value);
		else if (
			e.option === 'values'
			&& isPlainObject(written([...key, 'values']))
		) {
			const was = written([...key, 'values']) as Record<string, unknown>;
			const now = (e.value ?? {}) as Record<string, string>;
			for (const value of Object.keys(was))
				if (!Object.hasOwn(now, value))
					write([...key, 'values', value], undefined);
			for (const [value, text] of Object.entries(now))
				writeWording([...key, 'values', value], text);
			if (!Object.keys(now).length) write([...key, 'values'], undefined);
		} else write([...key, e.option], e.value);
		const options = written(key);
		if (isPlainObject(options) && Object.keys(options).length === 0)
			write(key, undefined);
	}
	const unit = indentOf(formattingOptions);
	const laid = new Set<string>();
	for (const key of keys) {
		if (laid.has(stringify(key))) continue;
		// Entries nobody edited keep the layout they have.
		if (written([...key, 'files']) !== undefined) continue;
		laid.add(stringify(key));
		out = laidOutAt(out, key, unit);
	}
	// A key holding a comment stays as written: its options edited are laid out each by itself.
	for (const [i, e] of edits.entries())
		out = laidOutAt(out, [...keys[i], e.option], unit);
	return out;
}

/** Lists the edits that make the options of the text `was` those of `now`: what `now` no longer has goes. */
export function auiChanges(was: string, now: string): AuiEdit[] {
	const [before, after] = [was, now].map((text) => {
		const read = readLoosely(text);
		return isPlainObject(read) ? read : {};
	});
	return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(
		(pattern) => {
			const [a, b] = [before, after].map((file) => {
				const options = Object.hasOwn(file, pattern) ? file[pattern] : {};
				return isPlainObject(options) ? options : {};
			});
			return [...new Set([...Object.keys(a), ...Object.keys(b)])]
				.filter((option) => stringify(a[option]) !== stringify(b[option]))
				.map((option) => ({
					pattern,
					option: option as keyof FieldOptions,
					value: b[option]
				}));
		}
	);
}

/** Holds the longest entry written on one line. */
const MAX_LINE = 100;

/** Writes JSON on one line, spaced as in an aui file: `{ "match": ["a.csv", "b.csv"] }`. */
export function spaced(v: unknown): string {
	if (Array.isArray(v)) return `[${v.map(spaced).join(', ')}]`;
	if (!isPlainObject(v)) return stringify(v);
	const fields = Object.entries(v).map(
		([k, x]) => `${stringify(k)}: ${spaced(x)}`
	);
	return fields.length ? `{ ${fields.join(', ')} }` : '{}';
}

/**
 * Adds an item to the end of the object or list `into` of a JSON text, which stays as it is around it: laid out
 * as its neighbors are, a line each or all on one. `item` writes it, given its line's indentation; none, on one line.
 */
function appended(
	text: string,
	into: JsonNode,
	unit: string,
	item: (indent?: string) => string
): string {
	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const close = into.offset + into.length - 1;
	const inside = text.slice(into.offset + 1, close);
	const end = into.offset + 1 + inside.trimEnd().length;
	const last = into.children?.at(-1);
	const lineIndent = (at: number) =>
		/^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', at - 1) + 1))![0];
	if (last && !inside.includes('\n'))
		return `${text.slice(0, end)}, ${item()}${text.slice(end)}`;
	const outer = lineIndent(into.offset);
	const indent = last ? lineIndent(last.offset) : outer + unit;
	const after = last ? last.offset + last.length : end;
	// What follows the last item: comments, and a comma where the file ends its lists with one.
	const rest = text.slice(after, end);
	const comma = createScanner(rest, true).scan() === Token.Comma;
	return [
		text.slice(0, after),
		last && !comma ? ',' : '',
		rest,
		eol,
		indent,
		item(indent).replaceAll('\n', eol),
		comma ? ',' : '',
		eol,
		outer,
		text.slice(close)
	].join('');
}

/**
 * Writes `entry` into the `files` of aui text, as the last one, or its schema into the entry at `at`: the rest of
 * the text, comments and layout, stays as it was. Text that can't take edits comes back as it is.
 */
export function withFileEntry(
	text: string,
	entry: { $: { schema: string } },
	at?: number
): string {
	if (!editableAui(text)) return text;
	const out = text.trim() ? text : '{}\n';
	const unit = indentOf(formattingOf(out));
	const root = parseTree(out, [], { allowTrailingComma: true })!;
	const nodeAt = (path: (string | number)[]) => findNodeAtLocation(root, path);
	if (at !== undefined) {
		const own = [...entryPath(at), ROOT_KEY];
		const was = nodeAt([...own, 'schema']);
		const schema = stringify(entry.$.schema);
		return was
			? out.slice(0, was.offset) + schema + out.slice(was.offset + was.length)
			: appended(out, nodeAt(own)!, unit, () => `"schema": ${schema}`);
	}
	const one = spaced(entry);
	const entryText = (indent?: string) =>
		indent === undefined || one.length <= MAX_LINE
			? one
			: layOut(entry, unit, 0).replaceAll('\n', `\n${indent}`);
	/** Writes `key` and `inner` in the brackets it goes in. */
	const holding =
		(key: string, [open, close]: string, inner: typeof entryText) =>
		(indent?: string) =>
			indent === undefined
				? `"${key}": ${open}${open === '{' ? ` ${inner()} ` : inner()}${close}`
				: `"${key}": ${open}\n${indent}${unit}${inner(indent + unit)}\n${indent}${close}`;
	const files = nodeAt([ROOT_KEY, 'files']);
	if (files) return appended(out, files, unit, entryText);
	const filesText = holding('files', '[]', entryText);
	const settings = nodeAt([ROOT_KEY]);
	return settings
		? appended(out, settings, unit, filesText)
		: appended(out, root, unit, holding(ROOT_KEY, '{}', filesText));
}

/** Gives one step of a file's indentation. */
const indentOf = ({ insertSpaces, tabSize }: FormattingOptions) =>
	insertSpaces ? ' '.repeat(tabSize ?? 2) : '\t';

/** Lays out the value at `key` a property per line (see layOut), where it holds no comment to lose. */
function laidOutAt(
	text: string,
	key: (string | number)[],
	unit: string
): string {
	const node = findNodeAtLocation(
		parseTree(text, [], { allowTrailingComma: true })!,
		key
	);
	if (!node) return text;
	const { offset, length } = node;
	if (hasComment(text.slice(offset, offset + length))) return text;
	return (
		text.slice(0, offset)
		+ layOut(getNodeValue(node), unit, key.length)
		+ text.slice(offset + length)
	);
}

function hasComment(text: string): boolean {
	let found = false;
	visit(text, { onComment: () => (found = true) });
	return found;
}

/** Writes options laid out as in a file, a property per line (see layOut). */
export function formatAui(
	auiOptions: Readonly<Record<string, unknown>>
): string {
	return `${layOut(auiOptions, '\t', 0)}\n`;
}

/** Tells whether `v` is a plain value, or an object of plain values only: `{ "by": "amount", "dir": "desc" }`. */
const flat = (v: unknown) =>
	!Array.isArray(v)
	&& (!isPlainObject(v)
		|| Object.values(v).every((x) => !Array.isArray(x) && !isPlainObject(x)));

/** Writes a plain value, or an object of plain values on one line, as `flat` takes them. */
const inline = (v: unknown) =>
	isPlainObject(v)
		? `{ ${Object.entries(v)
				.map(([k, x]) => `${stringify(k)}: ${stringify(x)}`)
				.join(', ')} }`
		: stringify(v);

/**
 * Writes JSON as aui files do: an object a property per line, a list of plain values on one
 * (`["id", "city"]`), and so a list of small objects of plain values (a sort's columns).
 * `depth`: the indentation the value starts at.
 */
function layOut(value: unknown, unit: string, depth: number): string {
	const inner = unit.repeat(depth + 1);
	const close = unit.repeat(depth);
	if (Array.isArray(value)) {
		if (value.every(flat)) return `[${value.map(inline).join(', ')}]`;
		const items = value.map((v) => inner + layOut(v, unit, depth + 1));
		return `[\n${items.join(',\n')}\n${close}]`;
	}
	if (!isPlainObject(value)) return stringify(value);
	const entries = Object.entries(value);
	if (!entries.length) return '{}';
	const lines = entries.map(
		([k, v]) => `${inner}${stringify(k)}: ${layOut(v, unit, depth + 1)}`
	);
	return `{\n${lines.join(',\n')}\n${close}}`;
}

/**
 * Finds what the cursor at `offset` in an aui file's text is on: an option of a key (`"view"` in
 * `"$": { "view": "code" }`) and, on the option's own value, that value. Undefined between keys or
 * on a key itself (`"$"`).
 */
export function optionAt(
	text: string,
	offset: number
): { option: string; value?: unknown } | undefined {
	const root = parseTree(text, [], {
		allowTrailingComma: true,
		disallowComments: false
	});
	const node = root && findNodeAtOffset(root, offset, true);
	if (!node) return undefined;
	const path = pathInEntry(getNodePath(node));
	if (path.length < 2) return undefined;
	const isKey =
		node.parent?.type === 'property' && node.parent.children?.[0] === node;
	const onValue =
		path.length === 2
		&& !isKey
		&& node.type !== 'object'
		&& node.type !== 'array';
	return { option: String(path[1]), ...(onValue && { value: node.value }) };
}
