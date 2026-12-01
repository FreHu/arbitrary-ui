// Decides which files beside a data file are read, and in what order: every host reads the same ones, each
// through its own file API.
import { besideSchema, schemaFiles } from '../infer/schema/schema-refs';
import { folderAuiPaths, localSchemaPath, sidecarNames } from './sidecar';

/**
 * Reads a folder by `/`-separated paths from it. A file it doesn't have, or a path it won't
 * reach (`../defs.json` from a folder that can't see its parent), reads as undefined.
 */
export interface FolderReader {
	read(path: string): Promise<string | undefined>;
}

export interface Beside {
	/** Holds the data's own aui file's text. */
	auiText?: string;
	css?: string;
	schema?: string;
	/** Holds where the schema was read, by path from the data's folder. */
	schemaPath?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder. */
	schemaFiles: Record<string, string>;
}

/**
 * Reads what lies beside the data file `dataName` in `folder`. The schema is where the data's own
 * `"$schema"` points, when that's a file there, else `name.schema.json`; `schema: false` leaves
 * it to the caller.
 */
export async function readBeside(
	folder: FolderReader,
	dataName: string,
	/** Holds the data's text, for a `$schema` it names. */
	dataText = '',
	{
		schema: withSchema = true,
		missingRef
	}: {
		schema?: boolean;
		/** Receives each file a `$ref` names that isn't there, by path from the schema's folder. */
		missingRef?: (path: string) => void;
	} = {}
): Promise<Beside> {
	const names = sidecarNames(dataName);
	const named = localSchemaPath(dataText);
	const [auiText, css, [schemaPath, schema]] = await Promise.all([
		folder.read(names.aui),
		folder.read(names.css),
		(async (): Promise<[string?, string?]> => {
			if (!withSchema) return [];
			const own = named ? await folder.read(named) : undefined;
			if (own !== undefined) return [named, own];
			const fallback = await folder.read(names.schema);
			return fallback === undefined ? [] : [names.schema, fallback];
		})()
	]);
	const refs = await schemaFiles(schema, async (p) => {
		const text = await folder.read(besideSchema(schemaPath!, p));
		if (text === undefined) missingRef?.(p);
		return text;
	});
	return {
		auiText,
		css,
		schema,
		schemaPath,
		schemaFiles: refs
	};
}

/** Holds a folder's `aui.json`: where it sits, by path from the opened folder, and its text. */
export interface FolderAui {
	path: string;
	text: string;
}

/**
 * Reads the `aui.json` files from the folders of `dataPaths` (by path from `root`) up to `root`, nearest
 * first. For several files opened together, those above any of them, each once, the deeper first.
 */
export async function readFolderAui(
	root: FolderReader,
	dataPaths: string | readonly string[]
): Promise<FolderAui[]> {
	const paths = [
		...new Set(
			(typeof dataPaths === 'string' ? [dataPaths] : dataPaths).flatMap(
				folderAuiPaths
			)
		)
	].sort((a, b) => b.split('/').length - a.split('/').length);
	const files = await Promise.all(
		paths.map(async (path) => {
			const text = await root.read(path);
			return text === undefined ? [] : [{ path, text }];
		})
	);
	return files.flat();
}
