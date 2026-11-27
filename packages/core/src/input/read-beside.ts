// Decides which files beside a data file are read, and in what order: every host reads the same ones, each
// through its own file API.
import { besideSchema, schemaFiles } from '../infer/schema-refs';
import {
	folderLabelsPaths,
	labelsLanguage,
	localSchemaPath,
	sidecarNames
} from './sidecar';

/**
 * Reads a folder by `/`-separated paths from it. A file it doesn't have, or a path it won't
 * reach (`../defs.json` from a folder that can't see its parent), reads as undefined.
 */
export interface FolderReader {
	read(path: string): Promise<string | undefined>;
	/** Lists the names of the files directly in the folder. */
	names(): Promise<string[]>;
}

export interface Beside {
	auiOptions?: string;
	css?: string;
	schema?: string;
	/** Holds where the schema was read, by path from the data's folder. */
	schemaPath?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder. */
	schemaFiles: Record<string, string>;
	/** Holds the data's labels files, by language. */
	labels: Record<string, string>;
	/** Holds its own labels file in every language. */
	ownLabels?: string;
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
	const [auiOptions, css, ownLabels, [schemaPath, schema], labels] =
		await Promise.all([
			folder.read(names.hints),
			folder.read(names.css),
			folder.read(names.ownLabels),
			(async (): Promise<[string?, string?]> => {
				if (!withSchema) return [];
				const own = named ? await folder.read(named) : undefined;
				if (own !== undefined) return [named, own];
				const fallback = await folder.read(names.schema);
				return fallback === undefined ? [] : [names.schema, fallback];
			})(),
			labelsIn(folder, dataName)
		]);
	const refs = await schemaFiles(schema, async (p) => {
		const text = await folder.read(besideSchema(schemaPath!, p));
		if (text === undefined) missingRef?.(p);
		return text;
	});
	return {
		auiOptions,
		css,
		schema,
		schemaPath,
		schemaFiles: refs,
		labels,
		ownLabels
	};
}

/** Reads the data's labels files in `folder`, by language. */
async function labelsIn(
	folder: FolderReader,
	dataName: string
): Promise<Record<string, string>> {
	const found = (await folder.names()).flatMap((n) => {
		const lang = labelsLanguage(dataName, n);
		return lang ? [[lang, n] as const] : [];
	});
	const texts = await Promise.all(found.map(([, n]) => folder.read(n)));
	return Object.fromEntries(
		found.flatMap(([lang], i) =>
			texts[i] === undefined ? [] : [[lang, texts[i]]]
		)
	);
}

/** Reads the `labels.json` files from the folder of `dataPath` (by path from `root`) up to `root`, nearest first. */
export async function readFolderLabels(
	root: FolderReader,
	dataPath: string
): Promise<{ path: string; text: string }[]> {
	const files = await Promise.all(
		folderLabelsPaths(dataPath).map(async (path) => {
			const text = await root.read(path);
			return text === undefined ? [] : [{ path, text }];
		})
	);
	return files.flat();
}
