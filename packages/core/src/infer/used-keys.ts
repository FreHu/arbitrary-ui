// Says which options a document has a use for: what an export holds of them (a page's options, a folder's aui.json).
// The others name fields of other data, which nobody who gets the export should read of.
import { comparedTexts, readied } from './as-shown';
import {
	bareName,
	EACH,
	matches,
	parsePattern,
	pathPattern,
	type AuiOptions,
	type FieldOptions,
	type Path
} from './aui';
import { rowLists } from './diff';
import { isBranch } from './find';
import { isInternalKey, isPlainObject } from './guards';
import { headerColumns } from './header-columns';
import { MarkdownDoc } from './markdown';
import { addedNames, markdownIn, unmatchedKeys } from './unmatched-keys';
import { openedText } from './values/mask';
import { placesMatching, splitTable } from './unnest';
import {
	markdownFiles,
	placedIn,
	reachingNothing,
	withFilesRead
} from './unused-masks';

/** Holds data and the options that apply to it, which may add columns to it. */
export interface DataUsing {
	value: unknown;
	auiOptions: AuiOptions;
	/** Holds what it states itself, and its schema. */
	schemaOptions?: AuiOptions;
}

/** Holds a document as it goes out, with the files it embeds that go too, by the paths its embeds write. */
export interface DocumentUsing extends DataUsing {
	/** Says where `value` sits in the document the options name; unset, it is the document. */
	path?: Path;
	embedded?: ReadonlyMap<string, DataUsing>;
}

const added = ({ auiOptions, schemaOptions = {} }: DataUsing) => [
	...addedNames(auiOptions),
	...addedNames(schemaOptions)
];

/** Puts `value` at `path` of an otherwise empty document. */
const placedAt = (value: unknown, path: Path): unknown =>
	path.reduceRight<unknown>((inner, step) => ({ [step]: inner }), value);

/** Adds the names of all fields in `value` to `names`, those inside a text of JSON too: far quicker than its places. */
function addNames(value: unknown, names: Set<string>, depth = 0) {
	if (depth > 500) return;
	if (typeof value === 'string')
		for (const part of openedText(value)?.parts ?? [])
			addNames(part, names, depth + 1);
	else if (Array.isArray(value))
		for (const x of value) addNames(x, names, depth + 1);
	else if (isPlainObject(value))
		for (const k in value) {
			names.add(k);
			addNames(value[k], names, depth + 1);
		}
}

/** Gives the values an option on `key` is for, each with its place: every field of a bare name, else where the path leads. */
function* valuesAt(
	root: unknown,
	key: string
): Generator<{ path: Path; value: unknown }> {
	const steps = parsePattern(key);
	if (steps) {
		yield* placesMatching(
			root,
			steps.map((s) => (s === '*' ? EACH : s))
		);
		return;
	}
	const { name } = bareName(key)!;
	function* walk(
		v: unknown,
		path: Path
	): Generator<{ path: Path; value: unknown }> {
		if (!isBranch(v) || path.length > 500) return;
		for (const [k, x] of Object.entries(v)) {
			const at = [...path, Array.isArray(v) ? Number(k) : k];
			if (k === name) yield { path: at, value: x };
			yield* walk(x, at);
		}
	}
	yield* walk(root, []);
}

/** Gives the tables whose rows don't tell their columns, a file's header alone does (headerColumns), each with its place. */
function* headersIn(
	v: unknown,
	path: Path
): Generator<{ path: Path; columns: readonly string[] }> {
	const columns = headerColumns(v);
	if (columns) yield { path, columns };
	else if (v instanceof MarkdownDoc)
		for (const [i, b] of v.blocks.entries())
			if (b.kind === 'data')
				yield* headersIn(b.value, [...path, 'blocks', i, 'value']);
			else if (b.kind === 'table')
				yield* headersIn(b.rows, [...path, 'blocks', i, 'rows']);
			else continue;
	else if (isPlainObject(v))
		for (const [k, x] of Object.entries(v)) yield* headersIn(x, [...path, k]);
}

/**
 * Gives the columns tables show at a place the data has nothing at: of two lists compared as one, of a table with a
 * row per item of its lists, and those a file's header alone names. A new view that makes such columns gets its line
 * here; `every option of the examples` (cut-options.spec.ts) finds one that lacks it.
 */
function* columnsMade(
	root: unknown,
	all: readonly DataUsing[]
): Generator<Path> {
	for (const { auiOptions, schemaOptions = {} } of all)
		for (const [key, own] of [
			...Object.entries(auiOptions),
			...Object.entries(schemaOptions)
		]) {
			// The file states its header's columns where it has no rows; the reader's own list may name others.
			const stated = schemaOptions[key] === own ? own.columns : undefined;
			if (own.view !== 'diff' && !own.unnest && !stated) continue;
			for (const { path, value } of valuesAt(root, key)) {
				yield* columnsAt(path, stated?.map(String) ?? []);
				yield* columnsAt(path, fieldsMade(value, own, path));
			}
		}
	for (const { path, columns } of headersIn(root, []))
		yield* columnsAt(path, columns);
}

const columnsAt = (at: Path, names: Iterable<string>) =>
	Array.from(names, (name): Path => [...at, 0, name]);

/** Lists the fields of the rows `options` make of `value`, which sits at `path`. */
function fieldsMade(
	value: unknown,
	{ view, unnest }: FieldOptions,
	path: Path
): Set<string> {
	const fields = new Set<string>();
	const lists = view === 'diff' ? rowLists(value) : undefined;
	const split =
		!lists && unnest && isBranch(value)
			? splitTable(value, unnest, path).rows
			: [];
	for (const rows of lists ? [lists[1], lists[3]] : [split])
		for (const row of rows) for (const k in row) fields.add(k);
	return fields;
}

/** Gives the last field a key names: `ms` of `$.rows[].ms`. */
const fieldOf = (key: string) =>
	bareName(key)?.name ?? parsePattern(key)?.findLast((s) => s !== '*');

/**
 * Lists the keys among `keys` that the document has a use for: a field's name or place in it or in a file it embeds,
 * or a column that options add to either. `"$"` is the document's own, and a column of ours is always there. An
 * embed that isn't among `embedded` holds nothing.
 */
export function usedKeys(
	keys: Iterable<string>,
	doc: DocumentUsing
): Set<string> {
	const { value, auiOptions, path = [], embedded } = doc;
	const all = [doc, ...(embedded?.values() ?? [])];
	const columns = new Set(all.flatMap((d) => added(d)));
	const used = new Set<string>();
	/** Holds the keys still looked for, by the name they are told by. */
	const open = new Map<string, string>();
	for (const key of keys) {
		const name = bareName(key)?.name;
		const field = fieldOf(key);
		if (field === undefined || field === EACH || isInternalKey(field))
			used.add(key);
		else if (columns.has(field)) used.add(key);
		else open.set(name ?? key, key);
	}
	const whole =
		value instanceof MarkdownDoc
			? withFilesRead(value, (_, file) => embedded?.get(file)?.value ?? null)
			: value;
	const texts = comparedTexts(whole, auiOptions) ?? whole;
	/** Takes out of `open` what `shown` has. */
	const look = (shown: unknown) => {
		const at = placedAt(shown, path);
		const files = markdownFiles(at);
		const made = [...columnsMade(at, all)];
		if (made.length) {
			const names = new Set(made.map((column) => column.at(-1)));
			for (const [name, key] of [...open]) {
				const bare = bareName(key);
				const has = bare
					? names.has(bare.name)
					: placedIn(key, files).some((p) => {
							const steps = parsePattern(p)!;
							return made.some((column) => matches(steps, column));
						});
				if (!has) continue;
				used.add(key);
				open.delete(name);
			}
		}
		const markdown = markdownIn(at).length > 0;
		if (!markdown) {
			// Nothing has the field: no need to look at every place.
			const names = new Set<string>();
			addNames(at, names);
			for (const [name, key] of [...open]) {
				const field = fieldOf(key)!;
				if (!names.has(field) && !/^\d+$/.test(field)) open.delete(name);
			}
		}
		if (!open.size) return;
		// A markdown file's keys may name its blocks, which only the first places; the second knows lists compared.
		const unmatched = (patterns: Iterable<string>) =>
			new Set(
				markdown
					? reachingNothing(patterns, at, auiOptions)
					: unmatchedKeys(patterns, at, auiOptions).map((k) => k.name)
			);
		const unused = unmatched(open.keys());
		// Side by side, an object's fields are the columns: `$[].en` of `{ "en": …, "sk": … }`.
		const sides = new Map(
			[...unused].flatMap((name) => {
				const steps = parsePattern(name);
				if (steps?.at(-2) !== '*') return [];
				const path = steps.map((step) => (step === '*' ? EACH : step));
				return [[pathPattern(path.toSpliced(-2, 1)), name] as const];
			})
		);
		if (sides.size) {
			const missing = unmatched(sides.keys());
			for (const [side, name] of sides)
				if (!missing.has(side)) unused.delete(name);
		}
		for (const [name, key] of [...open])
			if (!unused.has(name)) {
				used.add(key);
				open.delete(name);
			}
	};
	if (open.size) look(texts);
	// The views unwrap some documents (GraphQL's edges), and their options name what shows: by fields it has as written.
	if (open.size) {
		const shown = readied(whole).value;
		if (shown !== whole) look(shown);
	}
	return used;
}

/** Lists the options that hide: a page without one would show what its writer meant to keep back. */
const HIDES = [
	'hidden',
	'mask'
] as const satisfies readonly (keyof FieldOptions)[];

/** Keeps of an entry's options those that hide; undefined where none does. */
export function onlyHiding(
	options: Readonly<Record<string, unknown>>
): Record<string, unknown> | undefined {
	const kept = HIDES.flatMap((o) => (options[o] ? [[o, options[o]]] : []));
	return kept.length
		? (Object.fromEntries(kept) as Record<string, unknown>)
		: undefined;
}

/**
 * Leaves out of options the keys not in `used`. What hides stays whatever it names: it tells a field's name alone, and
 * a use of it missed here must not show the field.
 */
export const onlyUsed = (
	options: AuiOptions,
	used: ReadonlySet<string>
): AuiOptions =>
	Object.fromEntries(
		Object.entries(options).flatMap(([key, own]) => {
			const kept = used.has(key) ? own : onlyHiding({ ...own });
			return kept ? [[key, kept]] : [];
		})
	);
