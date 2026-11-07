import { SOURCE } from '@arbitrary-ui/core/i18n/index';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { humanizeKey, inSentence } from '@arbitrary-ui/core/infer/keys';
import { labelsLanguage } from '@arbitrary-ui/core/input/sidecar';

export interface Example {
	/** File or folder name without its extension. */
	id: string;
	name: string;
	/** The category folder it sits in, e.g. "05-charts". */
	category: string;
	/** A single-file example's file name, e.g. `55-flights.json`. */
	file?: string;
	/** A single-file example's data. */
	load?: () => Promise<string>;
	/** A folder example's files by name, combined as if opened together. */
	files?: Record<string, () => Promise<string>>;
	hints?: () => Promise<string>;
	css?: () => Promise<string>;
	/** Labels files by language: `name.cs.labels.json`. */
	labels?: Record<string, () => Promise<string>>;
	/** Its JSON Schema: `name.schema.json`. */
	schema?: () => Promise<string>;
}

export interface LoadedExample {
	text: string;
	hints: string;
	css: string;
	labels: Record<string, string>;
	schema: string;
}

type Loader = () => Promise<string>;

/**
 * Each folder next to this file is a category; every `name.json`, `.yaml`, `.csv` or `.tsv` in it is an
 * example, each in its own lazily loaded chunk. `name.hints.json` and `name.css` beside it load
 * into the Hints and CSS tabs, `name.cs.labels.json` words it in Czech, `name.schema.json` describes
 * it. A folder of `.json` files
 * inside a category is one example: they load as if opened together, e.g. side by side.
 * A leading `NN-` orders categories and examples, and is left out of the displayed names.
 * `scripts/generate-examples.ts` writes the numbered ones; the rest are checked in as they are.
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
		'!./*/*.hints.json',
		'!./*/*.labels.json',
		'!./*/*.schema.json'
	],
	{
		query: '?raw',
		import: 'default'
	}
);
const hintFiles = import.meta.glob<string>('./*/*.hints.json', {
	query: '?raw',
	import: 'default'
});
const labelFiles = import.meta.glob<string>('./*/*.labels.json', {
	query: '?raw',
	import: 'default'
});
const schemaFiles = import.meta.glob<string>('./*/*.schema.json', {
	query: '?raw',
	import: 'default'
});
const cssFiles = import.meta.glob<string>('./*/*.css', {
	query: '?raw',
	import: 'default'
});
const folderFiles = import.meta.glob<string>(
	['./*/*/*.json', './*/*/*.yaml', './*/*/*.csv'],
	{
		query: '?raw',
		import: 'default'
	}
);
/** The app's own UI catalogs (`en.yaml`, `cs.yaml`…), read where they live; the source first. */
const catalogFiles = Object.fromEntries(
	Object.entries(
		import.meta.glob<string>('../../core/src/i18n/*.yaml', {
			query: '?raw',
			import: 'default'
		})
	)
		.map(([path, load]) => [path.split('/').at(-1)!, load] as const)
		.sort(
			([a], [b]) =>
				Number(b === `${SOURCE}.yaml`) - Number(a === `${SOURCE}.yaml`)
		)
);

/** Multi-file examples by `category/folder`. */
const folders = new Map<string, Record<string, Loader>>();
for (const [path, load] of Object.entries(folderFiles)) {
	const [, category, dir, name] = path.split('/');
	const key = `${category}/${dir}`;
	if (!folders.has(key)) folders.set(key, {});
	folders.get(key)![name] = load;
}

const ORDER_PREFIX = /^(\d+)[-_ ]/;

/** `03-orders-with-hints` → "Orders with hints"; a name without separators (`1MB`) stays as written. */
function displayName(id: string): string {
	const bare = id.replace(ORDER_PREFIX, '');
	if (!/[-_\s]/.test(bare)) return bare.charAt(0).toUpperCase() + bare.slice(1);
	// A title written as prose, so sentence case: "Orders with nested objects".
	const title = humanizeKey(bare);
	return title.charAt(0) + inSentence(title.slice(1));
}

/** Numbered first, in number order; the rest alphabetically after them. */
function byOrder(a: string, b: string): number {
	const na = ORDER_PREFIX.exec(a)?.[1];
	const nb = ORDER_PREFIX.exec(b)?.[1];
	if (na && nb) return Number(na) - Number(nb);
	if (na || nb) return na ? -1 : 1;
	return displayName(a).localeCompare(displayName(b));
}

export const examples: Example[] = [
	...Object.entries(files).map(([path, load]) => {
		const base = path.replace(/\.(?:json|yaml|csv|tsv|log|jsonl)$/, '');
		const [, category, id] = base.split('/');
		return {
			id,
			file: path.split('/').at(-1),
			name: displayName(id),
			category,
			load,
			hints: hintFiles[`${base}.hints.json`],
			css: cssFiles[`${base}.css`],
			schema: schemaFiles[`${base}.schema.json`],
			labels: Object.fromEntries(
				Object.entries(labelFiles).flatMap(([p, l]) => {
					const lang = labelsLanguage(
						path.split('/').at(-1)!,
						p.split('/').at(-1)!
					);
					return lang && p.startsWith(`./${category}/`) ? [[lang, l]] : [];
				})
			)
		};
	}),
	...[...folders].map(([key, files]) => {
		const [category, id] = key.split('/');
		return { id, name: displayName(id), category, files };
	}),
	// This app's UI in the languages it ships, from its catalogs so it can't go stale: a
	// translation table, each message's comment as its note.
	{
		id: 'arbitrary-ui-translations',
		name: 'Arbitrary UI translations',
		category: '09-arbitrary-ui-files',
		files: catalogFiles
	},
	// This repo's package.json and its lock file, read where they live so they can't go stale.
	{
		id: 'npm-package',
		file: 'package.json',
		name: 'Npm package',
		category: '09-arbitrary-ui-files',
		load: async () => (await import('../../../package.json?raw')).default
	},
	{
		id: 'npm-package-lock',
		file: 'package-lock.json',
		name: 'Npm package lock',
		category: '09-arbitrary-ui-files',
		load: async () => (await import('../../../package-lock.json?raw')).default
	},
	// The JSON Schema the Hints tab validates against, read from the code so it can't go stale.
	{
		id: 'hints-schema',
		file: 'hints.schema.json',
		name: 'Hints schema',
		category: '09-arbitrary-ui-files',
		load: async () =>
			JSON.stringify(
				(await import('@arbitrary-ui/core/infer/hints')).HINTS_SCHEMA,
				null,
				2
			)
	}
].sort((a, b) => byOrder(a.category, b.category) || byOrder(a.id, b.id));

/** The examples by category, in order, each named for display: "05-charts" → "Charts". */
export const exampleGroups = examples.reduce<
	{ category: string; name: string; examples: Example[] }[]
>((groups, e) => {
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

export async function loadExample(e: Example): Promise<LoadedExample> {
	if (e.files) {
		const files = await Promise.all(
			Object.entries(e.files).map(async ([name, load]) => ({
				name,
				text: await load()
			}))
		);
		const c = combineFiles(files);
		return {
			text: c.text,
			hints: c.hints ?? '',
			css: '',
			labels: {},
			schema: ''
		};
	}
	const [text, hints, css, schema, labels] = await Promise.all([
		e.load?.() ?? '',
		e.hints?.() ?? '',
		e.css?.() ?? '',
		e.schema?.() ?? '',
		Promise.all(
			Object.entries(e.labels ?? {}).map(
				async ([lang, load]) => [lang, await load()] as const
			)
		)
	]);
	return { text, hints, css, schema, labels: Object.fromEntries(labels) };
}
