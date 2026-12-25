// Defines the settings of an aui file that say which data files it is for and what checks them, not how a
// value shows: "files", "match" and "schema". They sit inside "$" as every setting does, and are read out of
// it (readAui): none is an option of the document. Imports no options or translations, as hosts that only
// read files use it.
import { entryPatterns } from '../input/file-pattern';
import type { JsonSchema, Examples } from './aui-option';
import { isPlainObject } from './guards';

/** Names the one key whose object holds settings. Every other key names a field, whatever it is called. */
export const ROOT_KEY = '$';

/** Says whose `"$"` takes a setting: the aui file's own, or that of an entry of its `files`. */
type Place = 'file' | 'entry';

interface FileSetting {
	in: readonly Place[];
	/** Gives the JSON Schema rules a value must meet; the entries of `files` are aui-schema.ts's to add. */
	rules: () => JsonSchema;
	examples: Examples;
}

const NAME_RULES = { type: 'string', minLength: 1, pattern: '^[^/\\\\]+$' };

/** Holds each setting: where it goes and what it takes. A new one of this kind gets its line here. */
export const FILE_SETTINGS = {
	schema: {
		in: ['file', 'entry'],
		rules: () => ({ type: 'string', pattern: '\\S' }),
		examples: {
			valid: ['orders.schema.json', 'https://example.com/orders.json'],
			invalid: ['', ' ', 3, { label: 'Schema' }]
		}
	},
	match: {
		in: ['entry'],
		rules: () => ({
			oneOf: [NAME_RULES, { type: 'array', minItems: 1, items: NAME_RULES }]
		}),
		examples: {
			valid: ['statement-*.csv', ['a.json', 'b.json']],
			invalid: ['', '2026/a.csv', [], 3, { label: 'Match' }]
		}
	},
	files: {
		in: ['file'],
		rules: () => ({ type: 'array' }),
		examples: {
			valid: [[], [{ $: { match: 'a.json' }, amount: { hidden: true } }]],
			invalid: [3, 'a.json', { label: 'Files' }]
		}
	}
} as const satisfies Record<string, FileSetting>;

export type FileSettingName = keyof typeof FILE_SETTINGS;
export const FILE_SETTING_NAMES = Object.keys(
	FILE_SETTINGS
) as FileSettingName[];

/** Tells whether `"$"` of an aui file, or of an entry, takes the setting `name`. */
export const settingIn = (name: FileSettingName, place: Place) =>
	(FILE_SETTINGS[name].in as readonly Place[]).includes(place);

/** Holds the file settings an aui file's object, or an entry of it, has in its `"$"`, as written. */
export function fileSettings(
	options: unknown
): Partial<Record<FileSettingName, unknown>> {
	const own = isPlainObject(options) ? options[ROOT_KEY] : undefined;
	return isPlainObject(own) ? own : {};
}

/** Reads the schema an aui file's object, or an entry of it, names; undefined for none, or not a text. */
export function schemaOf(options: unknown): string | undefined {
	const { schema } = fileSettings(options);
	return typeof schema === 'string' && schema.trim()
		? schema.trim()
		: undefined;
}

/** Reads the file name patterns an entry matches; undefined where it names no files. */
export const matchOf = (entry: unknown): string[] | undefined =>
	entryPatterns(fileSettings(entry).match);

/** Gives where the `files` entry at `entry` sits in an aui file. */
export const entryPath = (entry: number) => [ROOT_KEY, 'files', entry];

/** Gives a place in an aui file as one from the start of the entry it is in; the place itself outside one. */
export const pathInEntry = <T extends string | number>(
	path: readonly T[]
): readonly T[] =>
	path.length > 3 && path[0] === ROOT_KEY && path[1] === 'files'
		? path.slice(3)
		: path;

/** Lists an aui file's entries as written, each with its place in the list. */
export function entriesOf(file: unknown): unknown[] {
	const { files } = fileSettings(file);
	return Array.isArray(files) ? files : [];
}
