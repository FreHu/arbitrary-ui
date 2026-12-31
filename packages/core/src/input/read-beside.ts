// Decides which files beside a data file are read, and in what order: every host reads the same ones, each
// through its own file API.
import {
	besideSchema,
	schemaFiles,
	schemaFromWeb
} from '../infer/schema/schema-refs';
import {
	schemasNamed,
	type NamedSchema,
	type NamesSchema
} from './named-schema';
import { textIn, type ReadBytes } from './text-in';
import { FOLDER_AUI, folderAuiPath, sidecarNames } from './sidecar';

/**
 * Reads a folder by `/`-separated paths from it. A file it doesn't have, or a path it won't
 * reach (`../defs.json` from a folder that can't see its parent), reads as undefined. It gives bytes, and
 * readText makes text of them: a host that decoded for itself would miss an encoding, and an aui file
 * that doesn't read sets no masks.
 */
export interface FolderReader {
	read: ReadBytes;
}

/** Reads the text of a file in `folder`, in the encoding it is in; undefined where there is none. */
export async function readText(
	folder: FolderReader,
	path: string
): Promise<string | undefined> {
	const bytes = await folder.read(path);
	return bytes && textIn(bytes);
}

export interface Beside {
	/** Holds the data's own aui file's text. */
	auiText?: string;
	/** Holds the text of the folder's `aui.json`, as read for the schema it names. */
	folderAuiText?: string;
	css?: string;
	schema?: string;
	/** Holds where the schema was read: its path from the data's folder, or its address. */
	schemaPath?: string;
	/** Says which aui file names that schema, where one does. */
	schemaBy?: NamedSchema['by'];
	/** Holds the files the schema's `$ref`s reach, by path from its folder or by address. */
	schemaFiles: Record<string, string>;
}

/** Reads a schema's text from its address, for a host that loads them; undefined where it can't, or may not. */
type ReadWeb = (url: string) => Promise<string | undefined>;

/**
 * Reads the schema the data file `names.name` goes by, and the files it refers to. The first there is of: the
 * one the data names itself, its own aui file's, `beside` (`name.schema.json`), its folder's `aui.json`'s.
 */
export async function readSchema(
	folder: FolderReader,
	names: NamesSchema,
	beside: string,
	web?: ReadWeb
): Promise<Pick<Beside, 'schema' | 'schemaPath' | 'schemaBy' | 'schemaFiles'>> {
	const { first, last } = schemasNamed(names);
	const inOrder: NamedSchema[] = [
		...first,
		{ written: beside, path: beside },
		...(last ? [last] : [])
	];
	for (const { path, url, by } of inOrder) {
		const loaded = url && (await web?.(url));
		const schema = path
			? await readText(folder, path)
			: loaded && schemaFromWeb(loaded, url);
		const at = path ?? url;
		if (typeof schema !== 'string' || at === undefined) continue;
		// One on the web that isn't a schema's text is none.
		if (!path && !schema) continue;
		return {
			schema,
			schemaPath: at,
			schemaBy: by,
			schemaFiles: await schemaFiles(
				schema,
				(p) => readText(folder, besideSchema(at, p)),
				web
			)
		};
	}
	return NO_SCHEMA;
}

/** Says there is none, each part named: a host lays what it reads again over what it read before. */
const NO_SCHEMA = {
	schema: undefined,
	schemaPath: undefined,
	schemaBy: undefined,
	schemaFiles: {}
};

/**
 * Reads what lies beside the data file `dataName` in `folder`: its aui file, its CSS and its schema
 * (readSchema). `schema: false` leaves the schema to the caller.
 */
export async function readBeside(
	folder: FolderReader,
	dataName: string,
	/** Holds the data's text, for the schema it names. */
	dataText = '',
	{
		schema: withSchema = true,
		folderAui: withFolderAui = true,
		web
	}: {
		schema?: boolean;
		/** Says whether the folder's `aui.json` applies, for the schema it names. */
		folderAui?: boolean;
		web?: ReadWeb;
	} = {}
): Promise<Beside> {
	const names = sidecarNames(dataName);
	const [auiText, css, folderAuiText] = await Promise.all([
		readText(folder, names.aui),
		readText(folder, names.css),
		withSchema && withFolderAui ? readText(folder, FOLDER_AUI) : undefined
	]);
	const schema = withSchema
		? await readSchema(
				folder,
				{ name: dataName, text: dataText, auiText, folderAuiText },
				names.schema,
				web
			)
		: NO_SCHEMA;
	return {
		auiText,
		css,
		...(folderAuiText !== undefined && { folderAuiText }),
		...schema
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
			const text = await readText(root, path);
			return text === undefined ? [] : [{ path, text }];
		})
	);
	return files.flat();
}
