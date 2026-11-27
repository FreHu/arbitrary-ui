import { type AuiOptions } from '../infer/aui';
import { stringify } from '../infer/json';
import { maskValue } from '../infer/mask';
import type { FolderAui } from './read-beside';
import { dataStem, sidecarNames } from './sidecar';
import { extensionStart } from './file-name';
import type { ZipFile } from './zip';

/** Holds a document as the app holds it: the data's text and what lies beside it. */
export interface WorkDoc {
	/** Holds the data file's name, `orders.csv`. */
	name: string;
	text: string;
	/** Holds the data as read, for masking. */
	value: unknown;
	/** Holds the options that apply, the schema's included: they say what is masked. */
	auiOptions: AuiOptions;
	/** Holds the aui file, CSS and schema tabs' text, as written. */
	auiText: string;
	css: string;
	schema: string;
	/** Holds the files the schema's `$ref`s reach, by path from the data's folder. */
	schemaFiles: Record<string, string>;
	/** Holds the folders' `aui.json`, nearest first: handed over as one. */
	folderAui?: readonly FolderAui[];
}

/** Cuts `path` to its folder, with the trailing slash: `tables/aui.json` → `tables/`. */
const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

/**
 * Lays folders' `aui.json` (nearest first) as they lie on disk, from the farthest one's folder down,
 * and says the folder the data goes in: the nearest's. Folders between hold none, so the data reads
 * the same options there as in its own folder.
 */
function folderLayout(folders: readonly FolderAui[]): {
	dataFolder: string;
	files: ZipFile[];
} {
	if (!folders.length) return { dataFolder: '', files: [] };
	const top = folderOf(folders[folders.length - 1].path);
	const under = (path: string) => path.slice(top.length);
	return {
		dataFolder: under(folderOf(folders[0].path)),
		files: [...folders]
			.reverse()
			.map((f) => ({ name: under(f.path), data: f.text }))
	};
}

/**
 * Builds the files to hand over for someone to keep working on: the data and its aui file, CSS and
 * schema, under the names the app finds them by, and its folders' `aui.json` in their folders, each as
 * written, so no wording is lost to merging them. Data a `mask` option covers goes masked, as JSON (a
 * CSV or YAML file can't be masked as itself); otherwise as written.
 */
export function workFiles(doc: WorkDoc): ZipFile[] {
	const masked = maskValue(doc.value, doc.auiOptions);
	const name = masked === doc.value ? doc.name : `${dataStem(doc.name)}.json`;
	const side = sidecarNames(name);
	const folders = folderLayout(doc.folderAui ?? []);
	const at = (n: string) => `${folders.dataFolder}${n}`;
	const files: ZipFile[] = [
		{
			name: at(name),
			data: masked === doc.value ? doc.text : `${stringify(masked, 2)}\n`
		},
		{ name: at(side.aui), data: doc.auiText },
		{ name: at(side.css), data: doc.css },
		{ name: at(side.schema), data: doc.schema },
		...folders.files,
		...Object.entries(doc.schemaFiles).map(([path, data]) => ({
			name: at(path),
			data
		}))
	];
	const seen = new Set<string>();
	return files.filter(
		(f) =>
			(typeof f.data !== 'string' || f.data.trim())
			&& !seen.has(f.name)
			&& seen.add(f.name)
	);
}

/** Holds several files opened as one comparison: the files, and the text and options combining them made. */
export interface Comparison {
	/** Holds every file opened together, sidecars included, as read. */
	files: ZipFile[];
	text: string;
	auiText: string;
}

/**
 * Builds what to hand over of a comparison: the files compared, each with the sidecars opened beside
 * it, for someone to open together again. Once the data, options or CSS were changed, or a `mask`
 * hides something, the files no longer say what is shown: then the combined document, as
 * {@link workFiles} writes it.
 */
export function comparisonFiles(c: Comparison, doc: WorkDoc): ZipFile[] {
	const asOpened =
		doc.text === c.text
		&& doc.auiText === c.auiText
		&& !doc.css.trim()
		&& maskValue(doc.value, doc.auiOptions) === doc.value;
	if (!asOpened) return workFiles(doc);
	// Two files of one name from different folders: the second becomes `name (2).json`.
	const seen = new Map<string, number>();
	return c.files.map((f) => {
		const n = (seen.get(f.name) ?? 0) + 1;
		seen.set(f.name, n);
		if (n === 1) return f;
		const at = extensionStart(f.name);
		return { ...f, name: `${f.name.slice(0, at)} (${n})${f.name.slice(at)}` };
	});
}
