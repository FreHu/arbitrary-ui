// Runs `arbitrary-ui infer-schema <file>`: writes a data file's JSON Schema from what the viewer detects in
// it, with the values it leaves out as exceptions told by path.
import {
	schemaFile,
	type CommentPlace
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { nameOf, PipedData, type DataInput } from './data-input';
import { breaksText, readData } from './export-file';

export {
	COMMENT_PLACES,
	type CommentPlace
} from '@arbitrary-ui/core/infer/schema/schema-file';

export interface DataSchemaFile {
	/** Holds the schema as JSON text, ending in a newline. */
	text: string;
	/** Lists where the data breaks its own schema: the exceptions the schema's comments count. */
	warnings: string[];
	/** Lists, with comments `stdout`, each one by the data path it describes (`$[].status: …`). */
	comments: string[];
}

export async function dataSchemaFile(
	input: DataInput,
	comments: CommentPlace = 'schema'
): Promise<DataSchemaFile> {
	const text = await readData(input);
	const { value } = parseResponse(text, nameOf(input));
	if (input instanceof PipedData) input.readAs(value, text);
	const file = schemaFile(value, comments);
	return {
		text: file.text,
		warnings: breaksText(file),
		comments: file.comments
	};
}
