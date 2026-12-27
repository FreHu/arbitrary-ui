// Runs `arbitrary-ui infer-schema <file>…`: writes the JSON Schema of one data file, or the one several
// files of a kind share, from what the viewer detects in them, with the values it leaves out as exceptions
// told by path.
import {
	schemaOfFiles,
	type CommentPlace
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { parseResponse, type Parsed } from '@arbitrary-ui/core/infer/wire';
import { optionsBeside } from '@arbitrary-ui/core/input/masked-file';
import { cellReading, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { folderOfInput, nameOf, PipedData, type DataInput } from './data-input';
import {
	goesWithData,
	kindsDiffer,
	masksUnknown,
	notDescribed
} from '@arbitrary-ui/core/input/shared-schema';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import {
	breaksText,
	maskWarnings,
	notExported,
	readDataFile
} from './export-file';
import { sayFileWarnings, warn } from './say-warnings';
import { toldBy } from '@arbitrary-ui/core/input/file-warnings';

export interface DataSchemaFile {
	/** Holds the schema as JSON text, ending in a newline. */
	text: string;
	/** Lists where the data breaks its own schema: the exceptions the schema's comments count. */
	warnings: string[];
	/** Lists, with comments `stdout`, each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

const bytesAt = (path: string) =>
	existsSync(path) ? new Uint8Array(readFileSync(path)) : undefined;

/** Holds a data file as read for its schema. */
interface SchemaInput {
	/** Names the file in what the command says. */
	name: string;
	value: unknown;
	auiOptions: AuiOptions;
	/** Says which masks of its own aui file hide nothing in it. */
	warnings: string[];
}

/** Reads a data file for its schema; the aui files beside it say which fields are masked. */
async function readForSchema(
	input: DataInput,
	name = nameOf(input)
): Promise<SchemaInput> {
	const { text, decoded, misnamed, leftOut } = await readDataFile(input);
	const dir = folderOfInput(input);
	const { auiOptions, unknown, own } =
		dir === undefined
			? { auiOptions: {} as AuiOptions, unknown: false, own: undefined }
			: await optionsBeside(nameOf(input), (name) =>
					Promise.resolve(bytesAt(join(dir, name)))
				);
	if (unknown) throw new Error(masksUnknown(name));
	let parsed: Parsed;
	try {
		// The aui files say how a CSV's cells read: whether its first line is the header, what holds a list.
		parsed = parseResponse(
			text,
			decoded && nameOf(input),
			cellReading(auiOptions)
		);
	} catch (e) {
		throw notExported(name, e, text);
	}
	const { value } = parsed;
	if (input instanceof PipedData) input.readAs(value, text);
	sayFileWarnings(name, {
		decoded,
		misnamed,
		leftOut,
		...toldBy(parsed, auiOptions),
		headerStated: auiOptions.$?.header !== undefined
	});
	const aui = join(dirname(name), sidecarNames(nameOf(input)).aui);
	return {
		name,
		value,
		auiOptions,
		warnings: maskWarnings(aui, own, value, auiOptions)
	};
}

/** Makes the schema of a data file. Of a field its aui files mask it holds the type alone. */
export async function dataSchemaFile(
	input: DataInput,
	comments?: CommentPlace
): Promise<DataSchemaFile> {
	const file = await readForSchema(input);
	const { text, comments: listed, breaks } = schemaOfFiles([file], comments);
	return {
		text,
		warnings: [...file.warnings, ...breaksText(breaks[0])],
		comments: listed
	};
}

/**
 * Makes the one schema that describes every data file of `paths`. A field masked in one of them is masked in
 * the schema. Files that share a name go by their paths from `from`. `data` lists the files read: a schema
 * among `paths` may be written over.
 */
export async function sharedSchemaFile(
	paths: readonly string[],
	comments?: CommentPlace,
	from = process.cwd()
): Promise<DataSchemaFile & { data: string[] }> {
	const given = [...new Set(paths)];
	const some = given.filter((p) => !goesWithData(basename(p)));
	const data = some.length ? some : given;
	const named = (path: string) =>
		given.filter((p) => basename(p) === basename(path)).length > 1
			? relative(from, path)
			: basename(path);
	warn(
		given.filter((p) => !data.includes(p)).map((p) => notDescribed(named(p)))
	);
	if (data.length === 1)
		return { ...(await dataSchemaFile(data[0], comments)), data };
	const files: SchemaInput[] = [];
	for (const path of data) files.push(await readForSchema(path, named(path)));
	const why = kindsDiffer(files);
	if (why !== undefined) throw new Error(why);
	const { text, comments: listed, breaks } = schemaOfFiles(files, comments);
	return {
		text,
		warnings: files.flatMap(({ name, warnings }, i) => [
			...warnings,
			...breaksText(breaks[i]).map((line) => `${name}: ${line}`)
		]),
		comments: listed,
		data
	};
}
