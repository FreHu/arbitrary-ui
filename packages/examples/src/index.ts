// Reading an example (combining files, decoding bytes, following a schema's `$ref`s) imports what it
// needs when it runs: a page that only lists the examples, such as the landing page, loads no parser.
import { stringify } from '@arbitrary-ui/core/infer/json';
import { SOURCE } from '@arbitrary-ui/core/i18n/messages';
import type { InputFile } from '@arbitrary-ui/core/input/combine';
import type { AuiFile, AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import {
	displayName,
	examplesFrom,
	placeExample,
	sortExamples,
	type Example
} from '@arbitrary-ui/core/examples';
import { CATEGORIES, EXAMPLES, HIDDEN_CATEGORY } from './order';

export type { Example };

export interface LoadedExample {
	text: string;
	/** Holds its aui file's text. */
	auiText: string;
	css: string;
	/** Lists the `aui.json` that applies to it: a single file's category's. A folder example's own is among its files. */
	folderAui: FolderAui[];
	/** Holds what the own aui files of a folder example's files say, each under its file's key (Combined.parts). */
	parts?: AuiFile;
	/** Holds what a folder example's files state themselves (Combined.stated). */
	stated?: AuiFile;
	schema: string;
	/** Holds the files its schema's `$ref`s reach, by name (schemaFiles). */
	schemaFiles: Record<string, string>;
	/** Holds a multi-file example's files, opened together as a comparison. */
	files?: InputFile[];
	/** Holds what an example read from its bytes states about how it shows (ReadFile.auiOptions), under its options. */
	documentOptions?: AuiOptions;
}

/**
 * Each folder next to this file is a category (see examplesFrom); every `name.json`, `.yaml`, `.toml`, `.csv`, `.tsv`, log, `.xml` or `.md` in it is an
 * example, each in its own lazily loaded chunk. `name.aui.json` and `name.css` beside it load into the
 * aui file's and CSS tabs, `name.schema.json` describes it, and the category's other `*.schema.json` files
 * (not examples themselves) are what its `$ref`s may point to. A folder of `.json` files inside a
 * category is one example: they load as if opened together, e.g. side by side, each file's own
 * `.aui.json` among them for its part, any other aui file (`aui.json`) for all of them. A category's
 * `aui.json` applies to every example in it, as a folder's does to the files below it: an example's
 * own aui file wins over it.
 * `order.ts` says in what order categories and examples show. `scripts/generate-examples.ts` writes
 * most of them; `markdown/` and `fixtures/dependency-upgrade/` are checked in as they are.
 */
// Vite requires the glob options as literals.
const files = import.meta.glob<string>(
	[
		'./*/*.json',
		'./*/*.yaml',
		'./*/*.toml',
		'./*/*.csv',
		'./*/*.tsv',
		'./*/*.log',
		'./*/*.jsonl',
		'./*/*.ndjson',
		'./*/*.xml',
		'./*/*.md',
		'!./*/*.aui.json',
		'!./*/aui.json',
		'!./*/*.schema.json'
	],
	{
		query: '?raw',
		import: 'default'
	}
);
const auiFiles = import.meta.glob<string>('./*/*.aui.json', {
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
const folderAuiFiles = import.meta.glob<string>('./*/aui.json', {
	query: '?raw',
	import: 'default'
});
// `blocks/` holds the files markdown pages' blocks are made from, for specs: not examples. A folder
// named as a markdown page beside it holds what the page embeds (examplesFrom).
const folderFiles = import.meta.glob<string>(
	['./*/*/*.json', './*/*/*.yaml', './*/*/*.csv', '!./blocks/**'],
	{
		query: '?raw',
		import: 'default'
	}
);

type Load = () => Promise<string>;

/** Groups `loads` by the language their path names, with `languageOf`. */
function byLanguage(
	loads: Record<string, Load>,
	languageOf: (path: string) => string
): Map<string, Load[]> {
	const found = new Map<string, Load[]>();
	for (const path of Object.keys(loads).sort()) {
		const language = languageOf(path);
		found.set(language, [...(found.get(language) ?? []), loads[path]]);
	}
	return found;
}

/** Holds the UI catalogs: core's, then each plugin's, whose keys sit under the plugin's name. */
const uiCatalogs = byLanguage(
	{
		...import.meta.glob<string>('../../core/src/i18n/*.yaml', {
			query: '?raw',
			import: 'default'
		}),
		...import.meta.glob<string>(['../../*/src/i18n/*.yaml', '!../../core/**'], {
			query: '?raw',
			import: 'default'
		})
	},
	(path) => baseName(path).replace(/\.yaml$/, '')
);
/** Holds the VS Code extension's own words: its manifest's (`package.nls.cs.json`) and its messages'. */
const vscodeLanguage = (path: string) =>
	/\.([a-z]{2,3}(?:-[a-z0-9]+)*)\.json$/i.exec(
		baseName(path).replace(/^(package\.nls|bundle\.l10n)/, '')
	)?.[1] ?? SOURCE;
const vscodeManifest = byLanguage(
	import.meta.glob<string>('../../../apps/vscode/package.nls*.json', {
		query: '?raw',
		import: 'default'
	}),
	vscodeLanguage
);
const vscodeMessages = byLanguage(
	import.meta.glob<string>('../../../apps/vscode/l10n/bundle.l10n*.json', {
		query: '?raw',
		import: 'default'
	}),
	vscodeLanguage
);

/** Writes a flat JSON object of words as a YAML section under `key`, its note above it. */
const yamlSection = (key: string, note: string, json: string) =>
	[
		`  # ${note}`,
		`  ${key}:`,
		...Object.entries(JSON.parse(json) as Record<string, string>).map(
			([k, v]) => `    ${stringify(k)}: ${stringify(v)}`
		)
	].join('\n');

/** Reads one language's words from everywhere they live, as one YAML text. */
async function catalogOf(language: string): Promise<string> {
	const ui = await Promise.all(
		(uiCatalogs.get(language) ?? []).map((l) => l())
	);
	const [manifest = '{}'] = await Promise.all(
		(vscodeManifest.get(language) ?? []).map((l) => l())
	);
	const [messages = '{}'] = await Promise.all(
		(vscodeMessages.get(language) ?? []).map((l) => l())
	);
	return [
		...ui,
		'# The VS Code extension, where it says something the viewer does not.',
		'vscode:',
		yamlSection(
			'commandsAndSettings',
			'Its Marketplace description, commands, settings and editor names.',
			manifest
		),
		yamlSection(
			'messages',
			'What it says in notifications and dialogs.',
			messages
		),
		''
	].join('\n');
}

/**
 * Holds the app's words in each language it ships (`en.yaml`, `cs.yaml`…), each built from the
 * catalogs where they live; the source first.
 */
const catalogFiles = Object.fromEntries(
	[...uiCatalogs.keys()]
		.sort((a, b) => Number(b === SOURCE) - Number(a === SOURCE))
		.map((language) => [`${language}.yaml`, () => catalogOf(language)] as const)
);

/** Holds the app's own examples: the folders beside this file, and the app's own files. */
const own: Example[] = [
	...examplesFrom(
		{
			data: files,
			aui: auiFiles,
			css: cssFiles,
			schemas: schemaGlob,
			folders: folderFiles,
			folderAui: folderAuiFiles,
			// Holds the files a markdown page embeds, in a folder named as it beside it:
			// `markdown/a-report-made-of-embedded-files/`.
			beside: import.meta.glob<string>(['./*/*/*', '!./blocks/**'], {
				query: '?url',
				import: 'default'
			})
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
	// Reads the JSON Schema the aui file's tab validates against from the code so it can't go stale,
	// with options of its own: each option a card, its description as markdown.
	{
		id: 'aui-schema',
		file: 'aui.schema.json',
		name: 'Aui file schema',
		category: 'arbitrary-ui-files',
		load: async () =>
			stringify(
				(await import('@arbitrary-ui/core/infer/aui-schema')).auiSchema(),
				2
			),
		aui: async () => (await import('./aui-schema.aui.json?raw')).default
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

/**
 * Groups the examples by category, in order, each named for display: "api-responses" → "API responses".
 * Leaves out the fixtures, which a link still opens (examples).
 */
export const exampleGroups = (extra: Example[] = []): ExampleGroup[] =>
	examples(extra)
		.filter((e) => e.category !== HIDDEN_CATEGORY)
		.reduce<ExampleGroup[]>((groups, e) => {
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
	const { readFile } = await import('@arbitrary-ui/core/input/decode');
	// An example's file has no date of its own: 0 says so (see readFile).
	const read = await readFile(
		new File([await bytes()], name, { lastModified: 0 })
	);
	return { text: read.decoded.text, auiOptions: read.auiOptions };
}

export async function loadExample(e: Example): Promise<LoadedExample> {
	const above = Promise.all(
		(e.folderAui ?? []).map(async (load, i) => ({
			path: e.folderAuiPaths?.[i] ?? 'aui.json',
			text: await load()
		}))
	);
	if (e.files || e.openedFiles) {
		const files = await Promise.all([
			...Object.entries(e.files ?? {}).map(async ([name, load]) => ({
				name,
				text: await load()
			})),
			...Object.entries(e.openedFiles ?? {}).map(async ([name, bytes]) => ({
				name,
				...(await readOpened(name, bytes))
			}))
		]);
		const { combineFiles } = await import('@arbitrary-ui/core/input/combine');
		const c = combineFiles(files);
		return {
			text: c.text,
			auiText: c.auiText ?? '',
			css: '',
			folderAui: await above,
			...(c.parts && { parts: c.parts }),
			...(c.stated && { stated: c.stated }),
			schema: '',
			schemaFiles: {},
			files
		};
	}
	const [data, auiText, css, schema, folderAui] = await Promise.all([
		e.bytes
			? readOpened(e.file ?? e.id, e.bytes)
			: { text: (await e.load?.()) ?? '', auiOptions: undefined },
		e.aui?.() ?? '',
		e.css?.() ?? '',
		e.schema?.() ?? '',
		above
	]);
	// Only what the schema refers to loads, each file in its own chunk.
	const { schemaFiles } =
		await import('@arbitrary-ui/core/infer/schema/schema-refs');
	const reached = await schemaFiles(schema, async (p) =>
		e.schemaFiles?.[p]?.()
	);
	return {
		text: data.text,
		auiText,
		css,
		schema,
		schemaFiles: reached,
		folderAui,
		...(data.auiOptions && { documentOptions: data.auiOptions })
	};
}
