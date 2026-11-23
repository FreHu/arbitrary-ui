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
	/** Holds the file or folder name without its extension. */
	id: string;
	name: string;
	/** Names the category folder it sits in, e.g. "05-charts". */
	category: string;
	/** Holds a single-file example's file name, e.g. `55-flights.json`. */
	file?: string;
	/** Loads a single-file example's data. */
	load?: Loader;
	/** Loads the file of an example read from its bytes by a plugin's file type (a workbook), in place of `load`. */
	bytes?: () => Promise<Blob>;
	/** Holds a folder example's files by name, combined as if opened together. */
	files?: Record<string, Loader>;
	hints?: Loader;
	css?: Loader;
	/** Holds the labels files by language: `name.cs.labels.json`. */
	labels?: Record<string, Loader>;
	/** Loads its own labels in every language: `name.labels.json`. */
	ownLabels?: Loader;
	/** Loads the `labels.json` of its category and of the folder of categories, nearest first. */
	folderLabels?: Loader[];
	/** Names where each of `folderLabels` sits, in the same order: `01-tables/labels.json`. */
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

const ORDER_PREFIX = /^(\d+)[-_ ]/;

/** Builds an example's name for a link (`?example=huge-table`): its id without the number that orders it, so renumbering keeps links. */
export const exampleLink = (e: Pick<Example, 'id'>) =>
	e.id.replace(ORDER_PREFIX, '');

/** Finds the example a link names: its id as written, else the one example whose link it is. */
export function exampleFromLink<E extends Pick<Example, 'id'>>(
	list: readonly E[],
	link: string
): E | undefined {
	const exact = list.find((e) => e.id === link);
	if (exact) return exact;
	const named = list.filter((e) => exampleLink(e) === link);
	return named.length === 1 ? named[0] : undefined;
}

/** Turns `03-orders-with-hints` into "Orders with hints"; a name without separators (`1MB`) stays as written. */
export function displayName(id: string): string {
	const bare = id.replace(ORDER_PREFIX, '');
	// One word: as a heading spells it (`xml` → "XML").
	if (/^[a-z]+$/.test(bare)) return humanizeKey(bare);
	if (!/[-_\s]/.test(bare)) return bare.charAt(0).toUpperCase() + bare.slice(1);
	// A title written as prose, so sentence case: "Orders with nested objects".
	// The first word as humanizeKey spells it ("JUnit report").
	const [first, ...rest] = humanizeKey(bare).split(' ');
	return [first, ...rest.map(inSentence)].join(' ');
}

/** Sorts numbered names first, in number order, and the rest alphabetically after them. */
export function byOrder(a: string, b: string): number {
	const na = ORDER_PREFIX.exec(a)?.[1];
	const nb = ORDER_PREFIX.exec(b)?.[1];
	if (na && nb) return Number(na) - Number(nb);
	if (na || nb) return na ? -1 : 1;
	return displayName(a).localeCompare(displayName(b));
}

/**
 * Builds examples from `import.meta.glob` results over a folder of categories, paths as `./NN-category/…`:
 * every data file is an example, `name.hints.json`, `name.css`, `name.cs.labels.json`, `name.labels.json` and
 * `name.schema.json` beside it its sidecars; a folder of data files inside a category is one
 * example, its files opened together. A `labels.json` in a category words its examples, one beside
 * the categories (`./labels.json`) every example, as a folder's does the files below it.
 */
export function examplesFrom(globs: {
	data: Record<string, Loader>;
	hints?: Record<string, Loader>;
	css?: Record<string, Loader>;
	labels?: Record<string, Loader>;
	schemas?: Record<string, Loader>;
	folders?: Record<string, Loader>;
	/** Holds `./labels.json` and `./NN-category/labels.json`. */
	folderLabels?: Record<string, Loader>;
	/** Holds the files at `./NN-category/folder/file` that the category's examples name by path, as URLs (`?url`). */
	beside?: Record<string, Loader>;
	/** Holds examples read from their bytes by a plugin's file type, as URLs (`?url`): `./01-tables/43-workbook.xlsx`. */
	opened?: Record<string, Loader>;
}): Example[] {
	const {
		hints = {},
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
					hints: hints[`${base}.hints.json`],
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
	];
}
