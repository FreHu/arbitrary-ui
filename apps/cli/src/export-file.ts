// Turns a data file on disk, with what lies beside it, into the page the web app's Export button saves:
// the same parsing, the same sidecars, laid together the same way. An agent's own options and CSS
// go over the sidecars'.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { setOwn } from '@arbitrary-ui/core/infer/record';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { resolvedCatalog } from '@arbitrary-ui/core/i18n/index';
import {
	parseAui,
	readAui,
	selectQuery,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { maskValue } from '@arbitrary-ui/core/infer/values/mask';
import {
	pointAt,
	runQuery,
	selectedValue,
	type Match
} from '@arbitrary-ui/core/infer/jsonpath';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	breakLines,
	schemaBreaks,
	type SchemaBreaks
} from '@arbitrary-ui/core/infer/schema/schema-file';
import {
	parsedFiles,
	schemaFiles
} from '@arbitrary-ui/core/infer/schema/schema-refs';
import { parseResponse, type Parsed } from '@arbitrary-ui/core/infer/wire';
import { readWithCompanion } from '@arbitrary-ui/core/input/decode';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	readBeside,
	readFolderAui,
	type Beside,
	type FolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import { sidecarNames, THEME_SUFFIX } from '@arbitrary-ui/core/input/sidecar';
import { sidecarOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { pageTitle, type ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import { withComments } from '@arbitrary-ui/viewer/source';
import {
	builtInName,
	builtInTheme,
	builtInThemes
} from '@arbitrary-ui/viewer/themes/index';
import type { Brand, Fonts } from '@arbitrary-ui/viewer/types';

export interface ReadOptions {
	/** Holds the agent's options, as text: laid over the sidecar options, pattern by pattern. */
	auiText?: string;
	/** Replaces the one beside the data with a JSON Schema of the data; `$ref`s resolve from `dir`. */
	schema?: { text: string; dir: string };
	/** Read the aui file, CSS and schema beside the data, and the folders' aui.json above it. */
	sidecars: boolean;
	/**
	 * Names the folder whose `aui.json`, and its subfolders' down to the data's, apply to the data, as an
	 * opened folder's do in the app. Unset, the data's own folder only: nothing above it is read.
	 */
	root?: string;
	/** Holds the UI's language, which the aui files' labels are read in. */
	language: string;
}

export interface ExportOptions extends ReadOptions {
	/** Holds the agent's CSS: after the sidecar CSS, so it wins. */
	css?: string;
	/** Names a built-in theme (`paper`), a `.theme.css` beside the data by its name, or a path to one. */
	theme?: string;
	/** Formats numbers and dates in this locale; unset, the reader's. */
	locale?: string;
	/** Sets the time zone; unset, the reader's. */
	timeZone?: string;
	dates?: 'absolute' | 'relative';
	keys?: 'labels' | 'names';
	/** Picks light or dark; unset follows the reader's device. */
	colorScheme?: 'light' | 'dark';
	fonts?: Fonts;
	title?: string;
	/** Holds a JSONPath query (RFC 9535): the page shows and carries only what it finds. */
	select?: string;
	/** Sets the line under the page: unset, the product's name; `false`, none (see ViewerSettings.brand). */
	brand?: Brand | false;
}

export interface Exported {
	doc: ExportedDoc;
	/** Lists what the reader would see flagged in the app: option errors, a theme not found. */
	warnings: string[];
}

const textOf = (path: string) =>
	existsSync(path) ? readFileSync(path, 'utf8') : undefined;

/** Lets `over`'s options win, option by option, where both have a pattern. */
export function overOptions(base: AuiOptions, over: AuiOptions): AuiOptions {
	const out: AuiOptions = { ...base };
	for (const [pattern, h] of Object.entries(over))
		setOwn(out, pattern, { ...out[pattern], ...h });
	return out;
}

/**
 * Lays the --options flag's options over `options` (overOptions), adding its mistakes to `warnings`;
 * refuses options that aren't JSON. Their labels read in `language`.
 */
export function overFlagOptions(
	auiOptions: AuiOptions,
	flag: string | undefined,
	warnings: string[],
	language: string
): AuiOptions {
	if (flag === undefined) return auiOptions;
	const agent = parseAui(flag, language);
	if (agent.invalid)
		throw new Error(`--options: not JSON. ${agent.errors.join(' ')}`);
	for (const e of agent.errors) warnings.push(`--options: ${e}`);
	return overOptions(auiOptions, agent.auiOptions);
}

/**
 * Finds where `value` breaks `schema`, as warning lines: by path, the first few and a count of the
 * rest. `files` holds the parsed files the schema's `$ref`s reach.
 */
export function schemaWarnings(
	value: unknown,
	schema: unknown,
	files: Record<string, unknown> = {}
): string[] {
	return breaksText(schemaBreaks(value, schema, files));
}

/** Lists where the data breaks a schema, one line each, and a line counting the rest. */
export function breaksText(found: SchemaBreaks): string[] {
	if (found.unchecked !== undefined)
		return [`Schema: couldn't check the data against it. ${found.unchecked}`];
	const { lines, more } = breakLines(found);
	if (more) lines.push(`…and ${more} more values that break the schema.`);
	return lines;
}

/**
 * Reads the data file with readWithCompanion: its text, and what a file read from its bytes states
 * about how it shows (a workbook's number formats).
 */
export async function readDataFile(
	path: string,
	locale?: string
): Promise<{ text: string; auiOptions?: AuiOptions }> {
	const file = new File([readFileSync(path)], basename(path), {
		lastModified: statSync(path).mtimeMs
	});
	const beside = async (name: string) =>
		textOf(join(dirname(path), name)) || undefined;
	// An exported page or report holds every item: it has no Read all.
	const read = await readWithCompanion(file, beside, locale, { whole: true });
	return { text: read.decoded.text, auiOptions: read.auiOptions };
}

/** Reads the data file's text with readWithCompanion. */
export const readData = async (path: string, locale?: string) =>
	(await readDataFile(path, locale)).text;

/**
 * Finds what `query` finds in `value`: one match where it sits, several as a list, each item masked
 * by its path in the file (the page masks the list by the list's own).
 */
function selectPart(
	value: unknown,
	query: string,
	name: string,
	auiOptions: AuiOptions,
	from: string
) {
	if (value instanceof MarkdownDoc)
		throw new Error(
			`${from}: ${name} is markdown, which has no parts to select.`
		);
	return selectedValue(queryMatches(value, query, name, from), (m) =>
		maskValue(m.value, auiOptions, m.path)
	);
}

/**
 * Lists every part of `value` that `query` finds, in the RFC's order. A query that isn't JSONPath stops
 * it with a caret under where it went wrong, and so does one that finds nothing. `from` names
 * where the query came from in errors.
 */
export function queryMatches(
	value: unknown,
	query: string,
	name: string,
	from: string
): Match[] {
	const r = runQuery(value, query);
	if ('error' in r && r.error.deeperThan !== undefined)
		throw new Error(
			`${from}: ${query} goes more than ${r.error.deeperThan} levels deep into ${name}, further than a query can search. Name the path to what you want instead of searching every level with "..".`
		);
	if ('error' in r)
		throw new Error(
			`${from}: ${r.error.message}\n${pointAt(query, r.error.position)}`
		);
	if (!r.matches.length)
		throw new Error(`${from}: nothing in ${name} matches ${query}.`);
	return r.matches;
}

/** Removes `select` on `$` from the options: the page shows what was selected, and mustn't select again. */
function withoutSelect(auiOptions: AuiOptions): AuiOptions {
	const root = auiOptions.$;
	if (root?.select === undefined) return auiOptions;
	const rest = { ...root };
	delete rest.select;
	return { ...auiOptions, $: rest };
}

function themeCss(
	theme: string | undefined,
	dir: string,
	warnings: string[]
): string {
	if (!theme) return '';
	const builtIn = builtInTheme(theme);
	if (builtIn) return builtIn.css;
	const beside = join(dir, `${theme}.theme.css`);
	const css =
		textOf(beside) ?? (THEME_SUFFIX.test(theme) ? textOf(theme) : undefined);
	if (css !== undefined) return css;
	const names = builtInThemes.map((t) => builtInName(t));
	warnings.push(
		`Theme "${theme}" not found: not built in (${names.join(', ')}), no ${theme}.theme.css beside the data. Exported in Slate.`
	);
	return '';
}

/** Holds a data file read as the app reads it, with its options laid together as the app lays them. */
export interface ReadDocument {
	name: string;
	dir: string;
	text: string;
	parsed: Parsed;
	auiOptions: AuiOptions;
	/** Holds a schema's options and a YAML file's comments, beneath `options`. */
	schemaOptions?: AuiOptions;
	schema?: { text: string; dir: string };
	schemaRefs: Record<string, string>;
	/** Holds the CSS beside the data. */
	css?: string;
	/** Lists option errors and schema files not found. */
	warnings: string[];
}

/**
 * Reads the `aui.json` files from the folders of `paths` up to `root`, nearest first, by their paths.
 * When `root` doesn't hold them all, the data's own folder stands for it: nothing above is read.
 */
export async function folderAuiOf(
	paths: readonly string[],
	root: string,
	warnings: string[]
): Promise<FolderAui[]> {
	const outside = (p: string) => {
		const within = relative(root, p);
		return within.startsWith('..') || isAbsolute(within);
	};
	if (paths.some(outside)) {
		warnings.push(
			`--root: ${root} doesn't hold the data, so only the aui.json beside it is read.`
		);
		root = dirname(paths[0]);
		if (paths.some(outside)) return [];
	}
	const files = await readFolderAui(
		fsReader(root),
		paths.map((p) => relative(root, p).split(sep).join('/'))
	);
	return files.map((f) => ({ text: f.text, path: join(root, f.path) }));
}

/** Reads a folder on disk. A `$ref` may reach anywhere the user can read: the command runs as them. */
export const fsReader = (dir: string): FolderReader => ({
	read: (p) => Promise.resolve(textOf(join(dir, p)))
});

export async function readDocument(
	path: string,
	o: ReadOptions,
	locale?: string
): Promise<ReadDocument> {
	const name = basename(path);
	const dir = dirname(path);
	const warnings: string[] = [];
	const { text, auiOptions: fileOptions } = await readDataFile(path, locale);
	let parsed: Parsed;
	try {
		parsed = parseResponse(text, name);
	} catch (e) {
		throw new Error(`${name}: couldn't read it. ${messageOf(e)}`, { cause: e });
	}

	const missingRef = (p: string) =>
		warnings.push(`Schema: ${p} not found, its $refs left out.`);
	// Takes the caller's schema, else what lies beside the data.
	const beside: Beside = o.sidecars
		? await readBeside(fsReader(dir), name, text, {
				schema: !o.schema,
				missingRef
			})
		: { schemaFiles: {} };
	const { auiText, schemaPath } = beside;
	// As --options: options that aren't JSON stop it, rather than a page or report made without them.
	if (auiText !== undefined) {
		const own = readAui(auiText);
		if (own.invalid)
			throw new Error(
				`${sidecarNames(name).aui}: not JSON. ${own.errors.join(' ')}`
			);
	}
	const schema =
		o.schema
		?? (beside.schema === undefined
			? undefined
			: { text: beside.schema, dir: dirname(join(dir, schemaPath!)) });
	const schemaRefs = o.schema
		? await schemaFiles(o.schema.text, (p) => {
				const t = textOf(join(o.schema!.dir, p));
				if (t === undefined) missingRef(p);
				return Promise.resolve(t);
			})
		: beside.schemaFiles;
	const fromSidecars = sidecarOptions({
		aui: auiText,
		folders: o.sidecars
			? await folderAuiOf([path], o.root ?? dir, warnings)
			: [],
		schema: schema?.text,
		schemaFiles: schemaRefs,
		language: o.language,
		names: {
			data: name,
			schema: o.schema ? '--schema' : schemaPath
		}
	});
	for (const p of fromSidecars.problems) warnings.push(`${p.name}: ${p.error}`);
	const auiOptions = overFlagOptions(
		fromSidecars.auiOptions,
		o.auiText,
		warnings,
		o.language
	);
	const schemaOptions = withComments(
		parsed.comments,
		fromSidecars.schemaOptions,
		fileOptions
	);
	return {
		name,
		dir,
		text,
		parsed,
		auiOptions,
		schemaOptions,
		schema,
		schemaRefs,
		css: beside.css,
		warnings
	};
}

export async function exportFile(
	path: string,
	o: ExportOptions
): Promise<Exported> {
	const read = await readDocument(path, o, o.locale ?? o.language);
	const { name, dir, parsed, auiOptions, schemaOptions, schema, schemaRefs } =
		read;
	const warnings = [...read.warnings];
	const css = [read.css, o.css].filter((c) => c?.trim()).join('\n');

	// Finds where the data breaks the schema: the page flags it, and the caller hears it here.
	if (schema) {
		let parsedSchema: unknown;
		try {
			parsedSchema = parseJson(schema.text);
		} catch {
			// A schema that doesn't parse is already a warning.
		}
		if (parsedSchema !== undefined)
			warnings.push(
				...schemaWarnings(parsed.value, parsedSchema, parsedFiles(schemaRefs))
			);
	}

	// Takes --select, else the select option: the page carries only what it finds.
	const query =
		o.select ?? selectQuery(auiOptions, parsed.value instanceof MarkdownDoc);
	const part =
		query === undefined
			? { value: parsed.value }
			: selectPart(
					parsed.value,
					query,
					name,
					auiOptions,
					o.select === undefined ? '"$".select' : '--select'
				);

	return {
		doc: {
			title: o.title ?? pageTitle(auiOptions, fileStem(name)),
			fileName: name,
			...part,
			log: !!parsed.log,
			auiOptions: withoutSelect(auiOptions),
			schemaOptions,
			// The schema describes the whole file: the page would flag the part against it.
			schema: query === undefined ? schema?.text : undefined,
			schemaFiles: query === undefined ? schemaRefs : undefined,
			format: {
				locale: o.locale,
				timeZone: o.timeZone,
				dates: o.dates ?? 'absolute',
				keys: o.keys ?? 'labels'
			},
			theme: themeCss(o.theme, dir, warnings),
			css,
			language: o.language,
			catalogs: { [o.language]: resolvedCatalog(o.language) },
			colorScheme: o.colorScheme,
			fonts: o.fonts,
			brand: o.brand
		},
		warnings
	};
}
