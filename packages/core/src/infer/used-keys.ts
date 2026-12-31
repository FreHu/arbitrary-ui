// Says which options a document has a use for: what an export holds of them (a page's options, a folder's aui.json).
// The others name fields of other data, which nobody who gets the export should read of.
import { comparedTexts, readied } from './as-shown';
import {
	bareName,
	EACH,
	parsePattern,
	type AuiOptions,
	type Path
} from './aui';
import { isInternalKey, isPlainObject } from './guards';
import { MarkdownDoc } from './markdown';
import { addedNames, markdownIn, unmatchedKeys } from './unmatched-keys';
import { openedText } from './values/mask';
import { reachingNothing, withFilesRead } from './unused-masks';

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
	const columns = new Set(
		[doc, ...(embedded?.values() ?? [])].flatMap((d) => added(d))
	);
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
		const left = markdown
			? reachingNothing(open.keys(), at, auiOptions)
			: unmatchedKeys(open.keys(), at, auiOptions).map((k) => k.name);
		const unused = new Set(left);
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

/** Leaves out of options the keys not in `used`. */
export const onlyUsed = <T>(
	options: Readonly<Record<string, T>>,
	used: ReadonlySet<string>
): Record<string, T> =>
	Object.fromEntries(Object.entries(options).filter(([key]) => used.has(key)));
