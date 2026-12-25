// Builds a data file's JSON Schema as a file to write: the schema the data shows (schemaFromData), its
// `$comment`s kept, listed apart or left out, and the values that break it, each by its path. The
// command line's `infer-schema`, the web app's Export and VS Code's command all write this.
import { pathPattern, type Path } from '../aui';
import { schemaErrorText } from './schema-errors';
import {
	schemaFromFiles,
	type JsonSchema,
	type SchemaSource
} from './schema-from-data';
import { validate } from './validate';
import { parseJson, stringify } from '../json';
import { messageOf } from '../guards';
import { parsedFiles } from './schema-refs';

/** Lists where the `$comment`s saying what each rule rests on go: in the schema, listed apart, or nowhere. */
export const COMMENT_PLACES = ['schema', 'stdout', 'none'] as const;
export type CommentPlace = (typeof COMMENT_PLACES)[number];

/** Limits how many values that break a schema are told; the rest are counted. */
export const MAX_SCHEMA_BREAKS = 20;

export interface SchemaBreak {
	/** Locates the value, to find it in the text. */
	at: Path;
	/** Names the value's path as options do: `$[211].status`. */
	path: string;
	/** Says what the schema expects there, in the reader's language. */
	text: string;
}

export interface SchemaBreaks {
	/** Holds the first MAX_SCHEMA_BREAKS. */
	breaks: SchemaBreak[];
	/** Counts the values that break it too and aren't among them. */
	more: number;
	/** Says why the data couldn't be checked against the schema at all. */
	unchecked?: string;
}

/**
 * Finds where `value` breaks `schema`, by path: the first MAX_SCHEMA_BREAKS and a count of the other values that do.
 * `files`: the parsed files the schema's `$ref`s reach.
 */
export function schemaBreaks(
	value: unknown,
	schema: unknown,
	files: Record<string, unknown> = {}
): SchemaBreaks {
	const { errors, values, unchecked } = validate(
		value,
		schema,
		files,
		MAX_SCHEMA_BREAKS
	);
	if (unchecked !== undefined)
		return {
			breaks: [],
			more: 0,
			unchecked
		};
	const breaks = errors.map((e) => ({
		at: e.path,
		path: pathPattern(e.path),
		text: schemaErrorText(e)
	}));
	return { breaks, more: values - valuesOf(breaks).size };
}

/**
 * Says what checking data against its schema came to: how many values break it, or why it wasn't checked, the
 * reason unset where the check itself couldn't run.
 */
export type SchemaChecked = { broken: number } | { unchecked?: string };

/** Counts the values of `value` that break the schema in `text`; `files`: the texts its `$ref`s reach. */
export function checkedAgainst(
	value: unknown,
	text: string,
	files: Record<string, string> = {}
): SchemaChecked {
	try {
		const { values, unchecked } = validate(
			value,
			parseJson(text),
			parsedFiles(files),
			0
		);
		return unchecked === undefined ? { broken: values } : { unchecked };
	} catch (e) {
		return { unchecked: messageOf(e) };
	}
}

/** Gives the paths of the values in `breaks`: one that breaks two rules is listed twice there. */
const valuesOf = (breaks: readonly SchemaBreak[]) =>
	new Set(breaks.map((b) => b.path));

/** Counts the values that break the schema. */
export const brokenValues = ({ breaks, more }: SchemaBreaks) =>
	valuesOf(breaks).size + more;

/** Lists the first `limit` breaks as `<path>: <text>` lines, and counts the values in none of them. */
export function breakLines(
	{ breaks, more }: SchemaBreaks,
	limit = breaks.length
): { lines: string[]; more: number } {
	const listed = breaks.slice(0, limit);
	return {
		lines: listed.map((b) => `${b.path}: ${b.text}`),
		more: more + valuesOf(breaks).size - valuesOf(listed).size
	};
}

interface SchemaText {
	/** Holds the schema as JSON text, indented with tabs, ending in a newline. */
	text: string;
	/** Holds, with comments `stdout`, each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

export interface SchemaFile extends SchemaText, SchemaBreaks {}

/**
 * Writes the one schema of several files' data as a file's text, and where each file breaks it, in their
 * order: the values the schema leaves out as likely mistakes, which its comments count. Of a field that
 * any of the files' options mask it says the type alone.
 */
export function schemaOfFiles(
	files: readonly SchemaSource[],
	comments: CommentPlace = 'schema'
): SchemaText & { breaks: SchemaBreaks[] } {
	const { schema } = schemaFromFiles(files);
	const listed: string[] = [];
	const written =
		comments === 'schema' ? schema : withoutComments(schema, '$', listed);
	return {
		text: `${stringify(written, '\t')}\n`,
		comments: comments === 'stdout' ? listed : [],
		breaks: files.map(({ value }) => schemaBreaks(value, schema))
	};
}

/** Writes the schema of one file's data (schemaOfFiles). */
export function schemaFile(
	value: unknown,
	{
		comments,
		...source
	}: { comments?: CommentPlace } & Omit<SchemaSource, 'value'> = {}
): SchemaFile {
	const { breaks, ...made } = schemaOfFiles([{ value, ...source }], comments);
	return { ...made, ...breaks[0] };
}

/** Matches the schema's own note that its comments say what each rule rests on: not a rule's. */
const ABOUT =
	/^Written by Arbitrary UI from the data(?: of [\d,]+ files)?: [^.]*\.?\s*/;

/** Copies `schema` without its `$comment`s, pushing each to `out` as `<data path>: <comment>`. */
function withoutComments(
	schema: JsonSchema,
	path: string,
	out: string[]
): JsonSchema {
	const { $comment, ...rest } = schema;
	const note = typeof $comment === 'string' ? $comment.replace(ABOUT, '') : '';
	if (note) out.push(`${path}: ${note}`);
	const sub = (s: unknown, p: string) =>
		withoutComments(s as JsonSchema, p, out);
	if (rest.items) rest.items = sub(rest.items, `${path}[]`);
	if (rest.properties)
		rest.properties = Object.fromEntries(
			Object.entries(rest.properties as JsonSchema).map(([k, s]) => [
				k,
				sub(s, `${path}${key(k)}`)
			])
		);
	if (
		rest.additionalProperties
		&& typeof rest.additionalProperties === 'object'
	)
		rest.additionalProperties = sub(rest.additionalProperties, `${path}.*`);
	return rest;
}

/** Writes a key in a data path: `.status`, or `["app.kubernetes.io/name"]` when it needs quoting. */
const key = (k: string) => pathPattern([k]).slice(1);
