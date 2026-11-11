// `arbitrary-ui infer-schema <file>`: a data file's JSON Schema, written from what the viewer detects in
// it, with the values it leaves out as exceptions told by path.
import { basename } from 'node:path';
import { schemaFromData } from '@arbitrary-ui/core/infer/schema-from-data';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readData, schemaBreaks } from './export-file';

export interface DataSchemaFile {
	/** The schema as JSON text, ending in a newline. */
	text: string;
	/** Where the data breaks its own schema: the exceptions the schema's comments count. */
	warnings: string[];
}

export async function dataSchemaFile(path: string): Promise<DataSchemaFile> {
	const { value } = parseResponse(await readData(path), basename(path));
	const { schema } = schemaFromData(value);
	return {
		text: `${JSON.stringify(schema, null, '\t')}\n`,
		warnings: schemaBreaks(value, schema)
	};
}
