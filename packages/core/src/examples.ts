// Lists the examples the app shows, from files named by convention: the app's own (packages/examples)
// and each plugin's, which a plugin builds with examplesFrom over its own folder.
import { humanizeKey, inSentence } from './infer/keys';
import { baseName, fileStem } from './input/file-name';
import {
	dataStem,
	folderAuiPaths,
	isDataFile,
	sidecarNames
} from './input/sidecar';

type Loader = () => Promise<string>;

export interface Example {
	/** Holds the file or folder name without its extension: unique among the examples, and its link. */
	id: string;
	name: string;
	/** Names the category folder it sits in, e.g. "tables". */
	category: string;
	/** Holds its place in its category, lower first (ExampleOrder); unset, it comes after those that have one. */
	rank?: number;
	/** Names the category its own comes after, for a category the app's order doesn't list (a plugin's). */
	categoryAfter?: string;
	/** Holds a single-file example's file name, e.g. `flights.json`. */
	file?: string;
	/** Loads a single-file example's data. */
	load?: Loader;
	/** Loads the file of an example read from its bytes by a plugin's file type (a workbook), in place of `load`. */
	bytes?: () => Promise<Blob>;
	/** Holds a folder example's files by name, combined as if opened together. */
	files?: Record<string, Loader>;
	/**
	 * Holds a folder example's files read from their bytes by a plugin's file type (two pictures), by
	 * name, combined as if opened together. `beside` holds them too, for the document naming them.
	 */
	openedFiles?: Record<string, () => Promise<Blob>>;
	/** Loads its aui file: `name.aui.json`. */
	aui?: Loader;
	css?: Loader;
	/** Loads the `aui.json` of its category and of the folder of categories, nearest first. */
	folderAui?: Loader[];
	/** Names where each of `folderAui` sits, in the same order: `tables/aui.json`. */
	folderAuiPaths?: string[];
	/** Loads its JSON Schema: `name.schema.json`. */
	schema?: Loader;
	/** Holds the category's other schema files by name, for its schema's `$ref`s: `common.schema.json`. */
	schemaFiles?: Record<string, Loader>;
	/**
	 * Holds files in folders of its category that its data names by path (`claude-md/song.wav`, a music
	 * block's), read as an opened folder's would be; for one read from its bytes, its own file, which
	 * its document names (a picture's).
	 */
	beside?: Record<string, () => Promise<Blob>>;
}

/** Builds an example's name for a link (`?example=huge-table`): its id, which is unique among the examples. */
export const exampleLink = (e: Pick<Example, 'id'>) => e.id;

/** Finds the example a link names. */
export const exampleFromLink = <E extends Pick<Example, 'id'>>(
	list: readonly E[],
	link: string
): E | undefined => list.find((e) => e.id === link);

/** Turns `orders-with-options` into "Orders with options"; a name without separators (`1MB`) stays as written. */
export function displayName(id: string): string {
	// One word: spelled for a heading (`xml` → "XML").
	if (/^[a-z]+$/.test(id)) return humanizeKey(id);
	if (!/[-_\s]/.test(id)) return id.charAt(0).toUpperCase() + id.slice(1);
	// A title written as prose, so sentence case: "Orders with nested objects".
	// The first word as humanizeKey spells it ("JUnit report").
	const [first, ...rest] = humanizeKey(id).split(' ');
	return [first, ...rest.map(inSentence)].join(' ');
}

/** Says in what order examples show: their categories', and each category's examples'. */
export interface ExampleOrder {
	/** Lists each category's examples by id, in the order they show; one left out comes after them, alphabetically. */
	examples?: Readonly<Record<string, readonly string[]>>;
	/** Names, for a category of its own, the category it comes after: a plugin's (`{ audio: 'comparisons' }`). */
	after?: Readonly<Record<string, string>>;
}

/** Gives an example its place by `order`: its rank in its category, and where its category goes. */
export function placeExample(e: Example, order: ExampleOrder): Example {
	const at = order.examples?.[e.category]?.indexOf(e.id) ?? -1;
	const after = order.after?.[e.category];
	return {
		...e,
		...(at >= 0 && { rank: at }),
		...(after && { categoryAfter: after })
	};
}

/**
 * Sorts examples: categories as `categories` lists them, a category placed `after` another right
 * behind it, the rest alphabetically at the end; in a category, ranked examples first, by rank, the
 * rest alphabetically.
 */
export function sortExamples<E extends Example>(
	list: readonly E[],
	categories: readonly string[]
): E[] {
	const order = [...categories];
	const placed = new Map<string, string>();
	for (const e of list)
		if (e.categoryAfter && !order.includes(e.category))
			placed.set(e.category, e.categoryAfter);
	for (const [category, after] of placed) {
		const at = order.indexOf(after);
		order.splice(at < 0 ? order.length : at + 1, 0, category);
	}
	const categoryRank = (c: string) => {
		const i = order.indexOf(c);
		return i < 0 ? order.length : i;
	};
	// Unranked examples after the ranked: a rank no list reaches.
	const rank = (e: Example) => e.rank ?? Number.MAX_SAFE_INTEGER;
	return [...list].sort(
		(a, b) =>
			categoryRank(a.category) - categoryRank(b.category)
			|| displayName(a.category).localeCompare(displayName(b.category))
			|| rank(a) - rank(b)
			|| a.name.localeCompare(b.name)
	);
}

/** Makes a loader of a file's bytes from a loader of its URL (`?url`). */
const blobAt =
	(url: Loader): (() => Promise<Blob>) =>
	async () =>
		(await fetch(await url())).blob();

/**
 * Groups the files of folder examples (`./category/folder/file`) by `category/folder`, each by its
 * name, as `load` makes their loaders.
 */
function byFolder<T>(
	glob: Record<string, Loader>,
	load: (l: Loader) => T
): Map<string, Record<string, T>>;
function byFolder(
	glob: Record<string, Loader>
): Map<string, Record<string, Loader>>;
function byFolder(
	glob: Record<string, Loader>,
	load: (l: Loader) => unknown = (l) => l
) {
	const out = new Map<string, Record<string, unknown>>();
	for (const [path, l] of Object.entries(glob)) {
		const [, category, dir, name] = path.split('/');
		const key = `${category}/${dir}`;
		if (!out.has(key)) out.set(key, {});
		out.get(key)![name] = load(l);
	}
	return out;
}

/**
 * Builds examples from `import.meta.glob` results over a folder of categories, paths as `./category/…`:
 * every data file is an example, `name.aui.json`, `name.css` and `name.schema.json` beside it its
 * sidecars; a folder of data files inside a category is one example, its files opened together, and so
 * is a folder of files a plugin reads from their bytes (`openedFolders`, two pictures). An
 * `aui.json` in a category applies to its examples, one beside the categories (`./aui.json`) to every
 * example, as a folder's does to the files below it.
 */
export function examplesFrom(
	globs: {
		data: Record<string, Loader>;
		aui?: Record<string, Loader>;
		css?: Record<string, Loader>;
		schemas?: Record<string, Loader>;
		folders?: Record<string, Loader>;
		/** Holds `./aui.json` and `./category/aui.json`. */
		folderAui?: Record<string, Loader>;
		/** Holds the files at `./category/folder/file` that the category's examples name by path, as URLs (`?url`). */
		beside?: Record<string, Loader>;
		/** Holds examples read from their bytes by a plugin's file type, as URLs (`?url`): `./tables/workbook.xlsx`. */
		opened?: Record<string, Loader>;
		/** Holds folder examples of such files, as URLs (`?url`): `./pictures/two-screenshots/light.png`. */
		openedFolders?: Record<string, Loader>;
	},
	order: ExampleOrder = {}
): Example[] {
	const { aui = {}, css = {}, schemas = {}, folderAui = {} } = globs;
	// A folder example's own aui.json is among its files; these are the ones above it.
	const foldersAbove = (category: string, name: string) => {
		const paths = folderAuiPaths(`${category}/${name}`).filter(
			(p) => folderAui[`./${p}`]
		);
		return {
			folderAui: paths.map((p) => folderAui[`./${p}`]),
			folderAuiPaths: paths
		};
	};
	const besideIn = (category: string) => {
		const prefix = `./${category}/`;
		const found = Object.entries(globs.beside ?? {}).flatMap(([path, url]) =>
			path.startsWith(prefix)
				? [[path.slice(prefix.length), blobAt(url)] as const]
				: []
		);
		return found.length ? { beside: Object.fromEntries(found) } : {};
	};
	const folders = byFolder(globs.folders ?? {});
	const openedFolders = byFolder(globs.openedFolders ?? {}, blobAt);
	return [
		...Object.entries(globs.data).flatMap(([path, load]) => {
			if (!isDataFile(baseName(path))) return [];
			const [, category, id] = dataStem(path).split('/');
			const side = sidecarNames(path);
			return [
				{
					id,
					file: baseName(path),
					name: displayName(id),
					category,
					load,
					aui: aui[side.aui],
					css: css[side.css],
					schema: schemas[side.schema],
					schemaFiles: Object.fromEntries(
						Object.entries(schemas).flatMap(([p, l]) =>
							p.startsWith(`./${category}/`) && p !== side.schema
								? [[baseName(p), l]]
								: []
						)
					),
					...foldersAbove(category, id),
					...besideIn(category)
				}
			];
		}),
		...Object.entries(globs.opened ?? {}).map(([path, url]) => {
			const [, category, file] = path.split('/');
			const id = fileStem(file);
			const bytes = blobAt(url);
			// Its document may name the file itself (a picture's), for the viewer to read back.
			return {
				id,
				file,
				name: displayName(id),
				category,
				bytes,
				beside: { [file]: bytes },
				...foldersAbove(category, id)
			};
		}),
		...[...folders].map(([key, files]) => {
			const [category, id] = key.split('/');
			return {
				id,
				name: displayName(id),
				category,
				files,
				...foldersAbove(category, id)
			};
		}),
		...[...openedFolders].map(([key, files]) => {
			const [category, id] = key.split('/');
			return {
				id,
				name: displayName(id),
				category,
				openedFiles: files,
				beside: files,
				...foldersAbove(category, id)
			};
		})
	].map((e) => placeExample(e, order));
}
