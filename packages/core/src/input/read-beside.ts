// Decides which files beside a data file are read, and in what order: every host reads the same ones, each
// through its own file API.
import {
	besideSchema,
	schemaFiles,
	schemaFromWeb
} from '../infer/schema/schema-refs';
import { namedSchema } from './named-schema';
import { folderAuiPath, sidecarNames } from './sidecar';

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
	/** Holds where the schema was read: its path from the data's folder, or its address. */
	schemaPath?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder or by address. */
	schemaFiles: Record<string, string>;
}

/**
 * Reads what lies beside the data file `dataName` in `folder`. The schema is where the data
 * itself says (namedSchema), when that's a file there, else `name.schema.json`; `schema: false` leaves
 * it to the caller.
 */
export async function readBeside(
	folder: FolderReader,
	dataName: string,
	/** Holds the data's text, for the schema it names. */
	dataText = '',
	{
		schema: withSchema = true,
		web
	}: {
		schema?: boolean;
		/** Reads a schema's text from its address, for a host that loads them; undefined where it can't, or may not. */
		web?: (url: string) => Promise<string | undefined>;
	} = {}
): Promise<Beside> {
	const names = sidecarNames(dataName);
	const named = namedSchema(dataText, dataName);
	const [auiText, css, [schemaPath, schema]] = await Promise.all([
		folder.read(names.aui),
		folder.read(names.css),
		(async (): Promise<[string?, string?]> => {
			if (!withSchema) return [];
			const own = named?.path && (await folder.read(named.path));
			if (typeof own === 'string' && named?.path) return [named.path, own];
			const loaded = named?.url && (await web?.(named.url));
			const fromWeb = loaded && schemaFromWeb(loaded, named.url!);
			if (fromWeb) return [named.url, fromWeb];
			const fallback = await folder.read(names.schema);
			return fallback === undefined ? [] : [names.schema, fallback];
		})()
	]);
	const refs = await schemaFiles(
		schema,
		(p) => folder.read(besideSchema(schemaPath!, p)),
		web
	);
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
 * Reads the `aui.json` in the folder of each of `dataPaths` (by path from `root`), each folder once, in
 * the order of the files. Folders above them never apply.
 */
export async function readFolderAui(
	root: FolderReader,
	dataPaths: string | readonly string[]
): Promise<FolderAui[]> {
	const paths = [
		...new Set(
			(typeof dataPaths === 'string' ? [dataPaths] : dataPaths).map(
				folderAuiPath
			)
		)
	];
	const files = await Promise.all(
		paths.map(async (path) => {
			const text = await root.read(path);
			return text === undefined ? [] : [{ path, text }];
		})
	);
	return files.flat();
}
