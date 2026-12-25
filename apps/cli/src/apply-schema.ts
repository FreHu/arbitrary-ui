// Says how a schema made from several files is applied to them: the `files` entry to put in their folder's
// `aui.json`. Writes nothing itself.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { schemaInAui } from '@arbitrary-ui/core/input/schema-in-aui';
import { schemaEntries } from '@arbitrary-ui/core/input/shared-schema';
import {
	FOLDER_AUI,
	isDataFile,
	isSchemaName
} from '@arbitrary-ui/core/input/sidecar';

/**
 * Says how to have the schema written at `schema` check the files at `paths`, and others like them. Undefined
 * where their folder's `aui.json` names it for them already.
 */
export function applySchemaHint(
	schema: string,
	paths: readonly string[]
): string | undefined {
	const dirs = [...new Set(paths.map((p) => dirname(resolve(p))))];
	if (dirs.length > 1)
		return `The files are in several folders, and an ${FOLDER_AUI} applies to its own folder alone. To check them against the schema, put a copy of it in each folder and name it in an ${FOLDER_AUI} there.`;
	const [dir] = dirs;
	const names = paths.map((p) => basename(p));
	const others = readdirSync(dir).filter(
		(n) => isDataFile(n) && !isSchemaName(n) && !names.includes(n)
	);
	const from = relative(dir, resolve(schema)).replaceAll('\\', '/');
	// On another drive the path stays absolute; an aui file reaches no folder above its own.
	const reached = !/^(\.\.(\/|$)|\/|[a-z]:)/i.test(from);
	const { byPattern, byName, also } = schemaEntries(
		names,
		others,
		reached ? from : basename(schema)
	);
	// A pattern that takes in other data would check it against a schema that wasn't made from it.
	const entry = byPattern && !also.length ? byPattern : byName;
	const file = join(dir, FOLDER_AUI);
	const there = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
	if (names.every((n) => schemaInAui(there, n)?.written === from))
		return undefined;
	const where =
		there !== undefined
			? `this entry to the "files" list inside "$" in ${file}:\n${stringify(entry)}`
			: `this to ${file}:\n${stringify({ $: { files: [entry] } })}`;
	return `To check these files against the schema, ${reached ? '' : 'move it into their folder and '}add ${where}`;
}
