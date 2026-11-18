// A data file's JSON Schema as a file to write: the schema the data shows (schemaFromData), its
// `$comment`s kept, listed apart or left out, and the values that break it, each by its path. The
// command line's `infer-schema`, the web app's Export and VS Code's command all write this.
import { pathPattern, type Path } from './hints';
import { schemaErrorText } from './schema-errors';
import { schemaFromData, type JsonSchema } from './schema-from-data';
import { validate } from './validate';

/** Where the `$comment`s saying what each rule rests on go: in the schema, listed apart, or nowhere. */
export const COMMENT_PLACES = ['schema', 'stdout', 'none'] as const;
export type CommentPlace = (typeof COMMENT_PLACES)[number];

/** At most this many values that break a schema told; the rest counted. */
export const MAX_SCHEMA_BREAKS = 20;

export interface SchemaBreak {
	/** Where the value is, to find it in the text. */
	at: Path;
	/** The value's path, as hints name it: `$[211].status`. */
	path: string;
	/** What the schema expects there, in the reader's language. */
	text: string;
}

export interface SchemaBreaks {
	/** The first MAX_SCHEMA_BREAKS. */
	breaks: SchemaBreak[];
	/** How many more there are. */
	more: number;
	/** Why the data couldn't be checked against the schema at all. */
	unchecked?: string;
}

/**
 * Where `value` breaks `schema`, by path: the first MAX_SCHEMA_BREAKS and a count of the rest.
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

/** The first `limit` breaks as `<path>: <text>` lines, and how many more there are. */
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
	/** The schema as JSON text, indented with tabs, ending in a newline. */
	text: string;
	/** With comments `stdout`: each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

/**
 * The schema of `value` as a file's text, and where the data breaks it: the values the schema
 * leaves out as likely mistakes, which its comments count.
 */
export function schemaFile(
	value: unknown,
	comments: CommentPlace = 'schema'
): SchemaFile {
	const { schema } = schemaFromData(value);
	const listed: string[] = [];
	const written =
		comments === 'schema' ? schema : withoutComments(schema, '$', listed);
	return {
		text: `${JSON.stringify(written, null, '\t')}\n`,
		comments: comments === 'stdout' ? listed : [],
		...schemaBreaks(value, schema)
	};
}

/** The schema's own note that its comments say what each rule rests on: not a rule's. */
const ABOUT = /^Written by Arbitrary UI from the data: [^.]*\.?\s*/;

/** `schema` without its `$comment`s, each pushed to `out` as `<data path>: <comment>`. */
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

/** A key in a data path: `.status`, or `["app.kubernetes.io/name"]` when it needs quoting. */
const key = (k: string) =>
	/^[A-Za-z_$][\w$-]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`;
