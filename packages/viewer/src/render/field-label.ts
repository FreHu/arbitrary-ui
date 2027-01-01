// Gives every field its heading: what the options call it, else its key as words, with what tells it from the
// fields beside it. A view asks here, so none shows a name the aui file changed.
import {
	optionsAt,
	type FieldOptions,
	type OptionLayers,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import {
	asLabel,
	// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the one place that words a key
	humanizeKey,
	prefixNeeded,
	type Label
} from '@arbitrary-ui/core/infer/keys';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { isPlainObject, valueAt } from '@arbitrary-ui/core/infer/guards';
import { isBlockPath } from './view-edits';

/** Holds what a heading goes by: the options, and whether the reader wants names as written. */
export interface LabelSettings extends OptionLayers {
	format: Pick<FormatOptions, 'keys'>;
}

/** Words a name as the headings are. For one that is no field (a tag's value, a definition): a field has fieldLabel. */
export const nameLabel = (
	name: string,
	{ keys }: Pick<FormatOptions, 'keys'>,
	keepPrefix = false
): Label => asLabel(keys === 'names' ? name : humanizeKey(name, keepPrefix));

/**
 * Makes the lookup of the headings of fields that show together, `names`: one keeps its namespace prefix where
 * another has the same name without it. It takes a field's path, and its options where the view has settled them.
 */
export function fieldLabels(s: LabelSettings, names: Iterable<string>) {
	let prefixed: ReadonlySet<string> | undefined;
	return (
		at: Path,
		options: Pick<FieldOptions, 'label'> | undefined = optionsAt(s, at)
	): Label =>
		headingOf(s, at, options, () => (prefixed ??= prefixNeeded(names)));
}

/** Gives the field at `at` its label, else its name in words; `prefixed` is asked only for one without a label. */
function headingOf(
	{ format }: LabelSettings,
	at: Path,
	options: Pick<FieldOptions, 'label'> | undefined,
	prefixed: () => ReadonlySet<string>
): Label {
	if (options?.label !== undefined && format.keys !== 'names')
		return asLabel(options.label);
	const key = String(at.at(-1));
	return nameLabel(key, format, prefixed().has(key));
}

/** Remembers which names of an object need their prefix: a list of search results asks for the same one in each line. */
const PREFIXED = new WeakMap<object, ReadonlySet<string>>();

const NONE: ReadonlySet<string> = new Set();

function prefixedIn(holder: unknown): ReadonlySet<string> {
	if (!isPlainObject(holder)) return NONE;
	let prefixed = PREFIXED.get(holder);
	if (!prefixed) {
		prefixed = prefixNeeded(Object.keys(holder));
		PREFIXED.set(holder, prefixed);
	}
	return prefixed;
}

/** Finds the heading of the field at `at`, in the object `holder`, whose names are read once. */
export const fieldLabel = (
	s: LabelSettings,
	at: Path,
	holder: unknown
): Label => headingOf(s, at, optionsAt(s, at), () => prefixedIn(holder));

/** Finds the heading of the field the value at `path` is, or is in a list of; undefined where it is in none. */
export function nearestLabel(
	s: LabelSettings & { root: unknown },
	path: Path
): Label | undefined {
	const last = path.findLastIndex((k) => typeof k === 'string');
	// A markdown file's own steps to a block name nothing its reader knows.
	if (last < (isBlockPath(path) ? 3 : 0)) return undefined;
	return fieldLabel(
		s,
		path.slice(0, last + 1),
		valueAt(s.root, path.slice(0, last))
	);
}
