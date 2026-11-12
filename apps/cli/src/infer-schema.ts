// `arbitrary-ui infer-schema <file>`: a data file's JSON Schema, written from what the viewer detects in
// it, with the values it leaves out as exceptions told by path.
import { basename } from 'node:path';
import {
	schemaFromData,
	type JsonSchema
} from '@arbitrary-ui/core/infer/schema-from-data';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readData, schemaBreaks } from './export-file';

/** Where the `$comment`s saying what each rule rests on go: in the schema, listed apart, or nowhere. */
export const COMMENT_PLACES = ['schema', 'stdout', 'none'] as const;
export type CommentPlace = (typeof COMMENT_PLACES)[number];

export interface DataSchemaFile {
	/** The schema as JSON text, ending in a newline. */
	text: string;
	/** Where the data breaks its own schema: the exceptions the schema's comments count. */
	warnings: string[];
	/** With comments `stdout`: each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

export async function dataSchemaFile(
	path: string,
	comments: CommentPlace = 'schema'
): Promise<DataSchemaFile> {
	const { value } = parseResponse(await readData(path), basename(path));
	const { schema } = schemaFromData(value);
	const warnings = schemaBreaks(value, schema);
	const listed: string[] = [];
	const written =
		comments === 'schema' ? schema : withoutComments(schema, '$', listed);
	return {
		text: `${JSON.stringify(written, null, '\t')}\n`,
		warnings,
		comments: comments === 'stdout' ? listed : []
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
