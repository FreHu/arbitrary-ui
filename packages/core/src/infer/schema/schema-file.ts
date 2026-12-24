// Builds a data file's JSON Schema as a file to write: the schema the data shows (schemaFromData), its
// `$comment`s kept, listed apart or left out, and the values that break it, each by its path. The
// command line's `infer-schema`, the web app's Export and VS Code's command all write this.
import {
	EACH,
	pathPattern,
	resolveOptions,
	type AuiOptions,
	type Path
} from '../aui';
import { isPlainObject } from '../guards';
import { schemaErrorText } from './schema-errors';
import { schemaFromData, type JsonSchema } from './schema-from-data';
import { validate } from './validate';
import { stringify } from '../json';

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
	/** Counts how many more there are. */
	more: number;
	/** Says why the data couldn't be checked against the schema at all. */
	unchecked?: string;
}

/**
 * Finds where `value` breaks `schema`, by path: the first MAX_SCHEMA_BREAKS and a count of the rest.
 * `files`: the parsed files the schema's `$ref`s reach.
 */
export function schemaBreaks(
	value: unknown,
	schema: unknown,
	files: Record<string, unknown> = {}
): SchemaBreaks {
	const { errors, total, unchecked } = validate(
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
	return {
		breaks: errors.map((e) => ({
			at: e.path,
			path: pathPattern(e.path),
			text: schemaErrorText(e)
		})),
		more: total - errors.length
	};
}

/** Counts the values that break the schema; past the breaks listed, a break is taken as a value. */
export const brokenValues = ({ breaks, more }: SchemaBreaks) =>
	new Set(breaks.map((b) => b.path)).size + more;

/** Lists the first `limit` breaks as `<path>: <text>` lines, and how many more there are. */
export function breakLines(
	{ breaks, more }: SchemaBreaks,
	limit = breaks.length
): { lines: string[]; more: number } {
	return {
		lines: breaks.slice(0, limit).map((b) => `${b.path}: ${b.text}`),
		more: more + Math.max(0, breaks.length - limit)
	};
}

export interface SchemaFile extends SchemaBreaks {
	/** Holds the schema as JSON text, indented with tabs, ending in a newline. */
	text: string;
	/** Holds, with comments `stdout`, each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

/**
 * Writes the schema of `value` as a file's text, and where the data breaks it: the values the schema
 * leaves out as likely mistakes, which its comments count. Of a field `auiOptions` mask it says the type alone.
 */
export function schemaFile(
	value: unknown,
	{
		comments = 'schema',
		auiOptions = {}
	}: { comments?: CommentPlace; auiOptions?: AuiOptions } = {}
): SchemaFile {
	const made = schemaFromData(value).schema;
	const isMasked = (path: Path) =>
		!!(path.length ? resolveOptions(auiOptions, path) : auiOptions.$)?.mask;
	const schema = typesOfMasked(made, [], isMasked);
	const listed: string[] = [];
	const written =
		comments === 'schema' ? schema : withoutComments(schema, '$', listed);
	return {
		text: `${stringify(written, '\t')}\n`,
		comments: comments === 'stdout' ? listed : [],
		...schemaBreaks(value, schema)
	};
}

/** Leaves of a masked field's schema its type: the values it takes, its lowest and highest would tell what the mask hides. */
function typesOfMasked(
	schema: JsonSchema,
	path: Path,
	isMasked: (path: Path) => boolean
): JsonSchema {
	if (isMasked(path)) {
		const { $schema, type } = schema;
		return {
			...($schema !== undefined && { $schema }),
			...(type !== undefined && { type })
		};
	}
	const inside = (s: unknown, at: Path) =>
		isPlainObject(s) ? typesOfMasked(s, at, isMasked) : s;
	const out: JsonSchema = { ...schema };
	for (const [k, s] of Object.entries(schema))
		if (k === 'items' || k === 'additionalProperties')
			out[k] = inside(s, [...path, EACH]);
		else if (k === 'properties' && isPlainObject(s))
			out[k] = Object.fromEntries(
				Object.entries(s).map(([f, x]) => [f, inside(x, [...path, f])])
			);
		else if (['anyOf', 'oneOf', 'allOf'].includes(k) && Array.isArray(s))
			out[k] = s.map((x) => inside(x, path));
	return out;
}

/** Matches the schema's own note that its comments say what each rule rests on: not a rule's. */
const ABOUT = /^Written by Arbitrary UI from the data: [^.]*\.?\s*/;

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
