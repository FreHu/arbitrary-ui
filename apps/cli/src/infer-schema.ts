// Runs `arbitrary-ui infer-schema <file>`: writes a data file's JSON Schema from what the viewer detects in
// it, with the values it leaves out as exceptions told by path.
import {
	schemaFile,
	type CommentPlace
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { parseResponse, type Parsed } from '@arbitrary-ui/core/infer/wire';
import { optionsBeside } from '@arbitrary-ui/core/input/masked-file';
import { cellReading, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { folderOfInput, nameOf, PipedData, type DataInput } from './data-input';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import {
	breaksText,
	maskWarnings,
	notExported,
	readDataFile
} from './export-file';
import { sayFileWarnings } from './say-warnings';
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

/** Makes the schema of a data file. The aui files beside it say which fields are masked: of those it holds the type alone. */
export async function dataSchemaFile(
	input: DataInput,
	comments: CommentPlace = 'schema'
): Promise<DataSchemaFile> {
	const { text, decoded, misnamed } = await readDataFile(input);
	const dir = folderOfInput(input);
	const { auiOptions, unknown, own } =
		dir === undefined
			? { auiOptions: {} as AuiOptions, unknown: false, own: undefined }
			: await optionsBeside(nameOf(input), (name) =>
					Promise.resolve(bytesAt(join(dir, name)))
				);
	if (unknown)
		throw new Error(
			`${nameOf(input)}: the aui file beside it isn't JSON, so its masks aren't known. A schema could tell what they hide.`
		);
	let parsed: Parsed;
	try {
		// The aui files say how a CSV's cells read: whether its first line is the header, what holds a list.
		parsed = parseResponse(
			text,
			decoded && nameOf(input),
			cellReading(auiOptions)
		);
	} catch (e) {
		throw notExported(nameOf(input), e, text);
	}
	const { value } = parsed;
	if (input instanceof PipedData) input.readAs(value, text);
	sayFileWarnings(nameOf(input), {
		decoded,
		misnamed,
		...toldBy(parsed),
		headerStated: auiOptions.$?.header !== undefined
	});
	const file = schemaFile(value, { comments, auiOptions });
	return {
		text: file.text,
		warnings: [
			...maskWarnings(sidecarNames(nameOf(input)).aui, own, value, auiOptions),
			...breaksText(file)
		],
		comments: file.comments
	};
}
