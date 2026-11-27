// Lists the examples the app shows, from files named by convention: the app's own (packages/examples)
// and each plugin's, which a plugin builds with examplesFrom over its own folder.
import { humanizeKey, inSentence } from './infer/keys';
import { baseName, fileStem } from './input/file-name';
import {
	dataStem,
	folderLabelsPaths,
	isDataFile,
	labelsLanguage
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
	auiOptions?: Loader;
	css?: Loader;
	/** Holds the labels files by language: `name.cs.labels.json`. */
	labels?: Record<string, Loader>;
	/** Loads its own labels in every language: `name.labels.json`. */
	ownLabels?: Loader;
	/** Loads the `labels.json` of its category and of the folder of categories, nearest first. */
	folderLabels?: Loader[];
	/** Names where each of `folderLabels` sits, in the same order: `tables/labels.json`. */
	folderLabelNames?: string[];
	/** Loads its JSON Schema: `name.schema.json`. */
	schema?: Loader;
	/** Holds the category's other schema files by name, for its schema's `$ref`s: `common.schema.json`. */
	schemaFiles?: Record<string, Loader>;
	/**
	 * Holds files in folders of its category that its data names by path (`claude-md/song.wav`, a music
	 * block's), read as an opened folder's would be.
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

/** Turns `orders-with-hints` into "Orders with options"; a name without separators (`1MB`) stays as written. */
export function displayName(id: string): string {
	// One word: as a heading spells it (`xml` → "XML").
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

/**
 * Builds examples from `import.meta.glob` results over a folder of categories, paths as `./category/…`:
 * every data file is an example, `name.hints.json`, `name.css`, `name.cs.labels.json`, `name.labels.json` and
 * `name.schema.json` beside it its sidecars; a folder of data files inside a category is one
 * example, its files opened together. A `labels.json` in a category words its examples, one beside
 * the categories (`./labels.json`) every example, as a folder's does the files below it.
 */
export function examplesFrom(
	globs: {
		data: Record<string, Loader>;
		auiOptions?: Record<string, Loader>;
		css?: Record<string, Loader>;
		labels?: Record<string, Loader>;
		schemas?: Record<string, Loader>;
		folders?: Record<string, Loader>;
		/** Holds `./labels.json` and `./category/labels.json`. */
		folderLabels?: Record<string, Loader>;
		/** Holds the files at `./category/folder/file` that the category's examples name by path, as URLs (`?url`). */
		beside?: Record<string, Loader>;
		/** Holds examples read from their bytes by a plugin's file type, as URLs (`?url`): `./tables/workbook.xlsx`. */
		opened?: Record<string, Loader>;
	},
	order: ExampleOrder = {}
): Example[] {
	const {
		auiOptions = {},
		css = {},
		labels = {},
		schemas = {},
		folderLabels = {}
	} = globs;
	// A folder example's own labels.json is among its files; these are the ones above it.
	const foldersAbove = (category: string, name: string) => {
		const paths = folderLabelsPaths(`${category}/${name}`).filter(
			(p) => folderLabels[`./${p}`]
		);
		return {
			folderLabels: paths.map((p) => folderLabels[`./${p}`]),
			folderLabelNames: paths
		};
	};
	const besideIn = (category: string) => {
		const prefix = `./${category}/`;
		const found = Object.entries(globs.beside ?? {}).flatMap(([path, url]) =>
			path.startsWith(prefix)
				? [
						[
							path.slice(prefix.length),
							async () => (await fetch(await url())).blob()
						] as const
					]
				: []
		);
		return found.length ? { beside: Object.fromEntries(found) } : {};
	};
	const folders = new Map<string, Record<string, Loader>>();
	for (const [path, load] of Object.entries(globs.folders ?? {})) {
		const [, category, dir, name] = path.split('/');
		const key = `${category}/${dir}`;
		if (!folders.has(key)) folders.set(key, {});
		folders.get(key)![name] = load;
	}
	return [
		...Object.entries(globs.data).flatMap(([path, load]) => {
			if (!isDataFile(baseName(path))) return [];
			const base = dataStem(path);
			const [, category, id] = base.split('/');
			return [
				{
					id,
					file: baseName(path),
					name: displayName(id),
					category,
					load,
					auiOptions: auiOptions[`${base}.hints.json`],
					css: css[`${base}.css`],
					schema: schemas[`${base}.schema.json`],
					schemaFiles: Object.fromEntries(
						Object.entries(schemas).flatMap(([p, l]) =>
							p.startsWith(`./${category}/`) && p !== `${base}.schema.json`
								? [[baseName(p), l]]
								: []
						)
					),
					ownLabels: labels[`${base}.labels.json`],
					labels: Object.fromEntries(
						Object.entries(labels).flatMap(([p, l]) => {
							const lang = labelsLanguage(baseName(path), baseName(p));
							return lang && p.startsWith(`./${category}/`) ? [[lang, l]] : [];
						})
					),
					...foldersAbove(category, id),
					...besideIn(category)
				}
			];
		}),
		...Object.entries(globs.opened ?? {}).map(([path, url]) => {
			const [, category, file] = path.split('/');
			const id = fileStem(file);
			return {
				id,
				file,
				name: displayName(id),
				category,
				bytes: async () => (await fetch(await url())).blob(),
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
		})
	].map((e) => placeExample(e, order));
}
