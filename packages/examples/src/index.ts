import { SOURCE } from '@arbitrary-ui/core/i18n/index';
import { schemaFiles } from '@arbitrary-ui/core/infer/schema-refs';
import { combineFiles, type InputFile } from '@arbitrary-ui/core/input/combine';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	displayName,
	examplesFrom,
	placeExample,
	sortExamples,
	type Example
} from '@arbitrary-ui/core/examples';
import { CATEGORIES, EXAMPLES } from './order';

export type { Example };

export interface LoadedExample {
	text: string;
	auiOptions: string;
	css: string;
	labels: Record<string, string>;
	/** Holds its own labels file in every language. */
	ownLabels?: string;
	/** Lists the `labels.json` files that word it, nearest first: a folder example's own, its category's, every example's. */
	folderLabels: string[];
	/** Holds where each of `folderLabels` sits, in the same order: `labels.json`, `tables/labels.json`. */
	folderLabelNames: string[];
	schema: string;
	/** Holds the files its schema's `$ref`s reach, by name (schemaFiles). */
	schemaFiles: Record<string, string>;
	/** Holds a multi-file example's files, opened together as a comparison. */
	files?: InputFile[];
	/** Holds what an example read from its bytes states about how it shows (ReadFile.auiOptions), under its options. */
	documentOptions?: AuiOptions;
}

/**
 * Each folder next to this file is a category (see examplesFrom); every `name.json`, `.yaml`, `.csv`, `.tsv`, log, `.xml` or `.md` in it is an
 * example, each in its own lazily loaded chunk. `name.hints.json` and `name.css` beside it load
 * into the Hints and CSS tabs, `name.cs.labels.json` words it in Czech, `name.labels.json` in every
 * language, `name.schema.json` describes
 * it, and the category's other `*.schema.json` files (not examples themselves) are what its `$ref`s
 * may point to. A folder of `.json` files inside a category is one example: they load as if
 * opened together, e.g. side by side, labeled by the labels files among them (`labels.json`).
 * A category's `labels.json` words every example in it, the one beside this file every example,
 * as a folder's words the files below it: the nearest wins, an example's own labels over both.
 * `order.ts` says in what order categories and examples show. `scripts/generate-examples.ts` writes
 * most of them; `markdown/` and `comparisons/dependency-upgrade/` are checked in as they are.
 */
// Vite requires the glob options as literals.
const files = import.meta.glob<string>(
	[
		'./*/*.json',
		'./*/*.yaml',
		'./*/*.csv',
		'./*/*.tsv',
		'./*/*.log',
		'./*/*.jsonl',
		'./*/*.ndjson',
		'./*/*.xml',
		'./*/*.md',
		'!./*/*.hints.json',
		'!./*/*.labels.json',
		'!./*/labels.json',
		'!./*/*.schema.json'
	],
	{
		query: '?raw',
		import: 'default'
	}
);
const auiFiles = import.meta.glob<string>('./*/*.hints.json', {
	query: '?raw',
	import: 'default'
});
const labelFiles = import.meta.glob<string>('./*/*.labels.json', {
	query: '?raw',
	import: 'default'
});
const schemaGlob = import.meta.glob<string>('./*/*.schema.json', {
	query: '?raw',
	import: 'default'
});
const cssFiles = import.meta.glob<string>('./*/*.css', {
	query: '?raw',
	import: 'default'
});
const folderLabelFiles = import.meta.glob<string>(
	['./labels.json', './*/labels.json'],
	{
		query: '?raw',
		import: 'default'
	}
);
// `blocks/` holds the files markdown pages' blocks are made from, for specs: not examples.
const folderFiles = import.meta.glob<string>(
	['./*/*/*.json', './*/*/*.yaml', './*/*/*.csv', '!./blocks/**'],
	{
		query: '?raw',
		import: 'default'
	}
);
/** Holds the app's own UI catalogs (`en.yaml`, `cs.yaml`…), read where they live; the source first. */
const catalogFiles = Object.fromEntries(
	Object.entries(
		import.meta.glob<string>('../../core/src/i18n/*.yaml', {
			query: '?raw',
			import: 'default'
		})
	)
		.map(([path, load]) => [baseName(path), load] as const)
		.sort(
			([a], [b]) =>
				Number(b === `${SOURCE}.yaml`) - Number(a === `${SOURCE}.yaml`)
		)
);

/** Holds the app's own examples: the folders beside this file, and the app's own files. */
const own: Example[] = [
	...examplesFrom(
		{
			data: files,
			auiOptions: auiFiles,
			css: cssFiles,
			labels: labelFiles,
			schemas: schemaGlob,
			folders: folderFiles,
			folderLabels: folderLabelFiles
		},
		{ examples: EXAMPLES }
	),
	// Builds this app's UI in the languages it ships, from its catalogs so it can't go stale: a
	// translation table, each message's comment as its note.
	{
		id: 'arbitrary-ui-translations',
		name: 'Arbitrary UI translations',
		category: 'arbitrary-ui-files',
		files: catalogFiles
	},
	// Reads this repo's package.json and its lock file where they live so they can't go stale.
	{
		id: 'npm-package',
		file: 'package.json',
		name: 'Npm package',
		category: 'arbitrary-ui-files',
		load: async () => (await import('../../../package.json?raw')).default
	},
	{
		id: 'npm-package-lock',
		file: 'package-lock.json',
		name: 'Npm package lock',
		category: 'arbitrary-ui-files',
		load: async () => (await import('../../../package-lock.json?raw')).default
	},
	// Reads the JSON Schema the Hints tab validates against from the code so it can't go stale,
	// with options of its own: each option a card, its description as markdown.
	{
		id: 'hints-schema',
		file: 'hints.schema.json',
		name: 'Hints schema',
		category: 'arbitrary-ui-files',
		load: async () =>
			JSON.stringify(
				(await import('@arbitrary-ui/core/infer/aui-schema')).auiSchema(),
				null,
				2
			),
		auiOptions: async () =>
			(await import('./hints-schema.hints.json?raw')).default
	}
].map((e) => placeExample(e, { examples: EXAMPLES }));

/** Lists every example: the app's own and `extra` (the shipped plugins'), in category and example order. */
export const examples = (extra: Example[] = []): Example[] =>
	sortExamples([...own, ...extra], CATEGORIES);

export type ExampleGroup = {
	category: string;
	name: string;
	examples: Example[];
};

/** Groups the examples by category, in order, each named for display: "database-exports" → "Database exports". */
export const exampleGroups = (extra: Example[] = []): ExampleGroup[] =>
	examples(extra).reduce<ExampleGroup[]>((groups, e) => {
		const last = groups.at(-1);
		if (last?.category === e.category) last.examples.push(e);
		else
			groups.push({
				category: e.category,
				name: displayName(e.category),
				examples: [e]
			});
		return groups;
	}, []);

/**
 * Reads an example file from its bytes as an opened file is read (a workbook through its plugin): the
 * document's JSON, the text the editor shows, which parses back to the same document; and what the
 * file states about how it shows.
 */
async function readOpened(name: string, bytes: () => Promise<Blob>) {
	const read = await readFile(new File([await bytes()], name));
	return { text: read.decoded.text, auiOptions: read.auiOptions };
}

export async function loadExample(e: Example): Promise<LoadedExample> {
	const above = Promise.all((e.folderLabels ?? []).map((load) => load()));
	if (e.files) {
		const files = await Promise.all(
			Object.entries(e.files).map(async ([name, load]) => ({
				name,
				text: await load()
			}))
		);
		const c = combineFiles(files);
		const own = c.labels.folders ?? [];
		return {
			text: c.text,
			auiOptions: c.auiOptions ?? '',
			css: '',
			labels: c.labels.byLanguage ?? {},
			ownLabels: c.labels.own,
			folderLabels: [...own, ...(await above)],
			folderLabelNames: [
				...own.map(() => `${e.category}/${e.id}/labels.json`),
				...(e.folderLabelNames ?? [])
			],
			schema: '',
			schemaFiles: {},
			files
		};
	}
	const [data, auiOptions, css, schema, ownLabels, labels, folderLabels] =
		await Promise.all([
			e.bytes
				? readOpened(e.file ?? e.id, e.bytes)
				: { text: (await e.load?.()) ?? '', auiOptions: undefined },
			e.auiOptions?.() ?? '',
			e.css?.() ?? '',
			e.schema?.() ?? '',
			e.ownLabels?.(),
			Promise.all(
				Object.entries(e.labels ?? {}).map(
					async ([lang, load]) => [lang, await load()] as const
				)
			),
			above
		]);
	// Only what the schema refers to loads, each file in its own chunk.
	const reached = await schemaFiles(schema, async (p) =>
		e.schemaFiles?.[p]?.()
	);
	return {
		text: data.text,
		auiOptions,
		css,
		schema,
		schemaFiles: reached,
		labels: Object.fromEntries(labels),
		ownLabels,
		folderLabels,
		folderLabelNames: e.folderLabelNames ?? [],
		...(data.auiOptions && { documentOptions: data.auiOptions })
	};
}
