// Turns a data file on disk, with what lies beside it, into the page the web app's Export button saves:
// the same parsing, the same sidecars, laid together the same way. An agent's own options and CSS
// go over the sidecars'.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { setOwn } from '@arbitrary-ui/core/infer/record';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { resolvedCatalog } from '@arbitrary-ui/core/i18n/index';
import {
	parseAui,
	selectQuery,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { maskValue } from '@arbitrary-ui/core/infer/mask';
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
} from '@arbitrary-ui/core/infer/schema-file';
import { parsedFiles, schemaFiles } from '@arbitrary-ui/core/infer/schema-refs';
import { parseResponse, type Parsed } from '@arbitrary-ui/core/infer/wire';
import { readWithCompanion } from '@arbitrary-ui/core/input/decode';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	readBeside,
	readFolderLabels,
	type Beside,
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
	auiOptions?: string;
	/** Replaces the one beside the data with a JSON Schema of the data; `$ref`s resolve from `dir`. */
	schema?: { text: string; dir: string };
	/** Read the options, CSS, labels and schema beside the data. */
	sidecars: boolean;
	/**
	 * Names the folder whose `labels.json`, and its subfolders' down to the data's, word the data, as an
	 * opened folder's do in the app. Unset, the data's own folder only: nothing above it is read.
	 */
	root?: string;
	/** Holds the UI's language, and the labels file read. */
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
	mode?: 'light' | 'dark';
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
 * Lays the --hints flag's options over `options` (overOptions), adding its mistakes to `warnings`;
 * refuses options that aren't JSON.
 */
export function overFlagOptions(
	auiOptions: AuiOptions,
	flag: string | undefined,
	warnings: string[]
): AuiOptions {
	if (flag === undefined) return auiOptions;
	const agent = parseAui(flag);
	if (agent.invalid)
		throw new Error(`--hints: not JSON. ${agent.errors.join(' ')}`);
	for (const e of agent.errors) warnings.push(`--hints: ${e}`);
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
	const file = new File([readFileSync(path)], basename(path));
	const beside = async (name: string) =>
		textOf(join(dirname(path), name)) || undefined;
	const read = await readWithCompanion(file, beside, locale);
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
		`Theme "${theme}" not found: not built in (${names.join(', ')}), no ${theme}.theme.css beside the data. Exported without a theme.`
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
 * Reads the `labels.json` files from the data's folder up to `root`, nearest first, by their paths. A
 * data file outside `root` takes its own folder's only.
 */
async function folderLabelsOf(
	path: string,
	root: string,
	warnings: string[]
): Promise<{ text: string; path: string }[]> {
	let within = relative(root, path);
	if (within.startsWith('..') || isAbsolute(within)) {
		warnings.push(
			`--root: ${root} doesn't hold the data, so only the labels.json beside it is read.`
		);
		root = dirname(path);
		within = basename(path);
	}
	const files = await readFolderLabels(
		fsReader(root),
		within.split(sep).join('/')
	);
	return files.map((f) => ({ text: f.text, path: join(root, f.path) }));
}

/** Reads a folder on disk. A `$ref` may reach anywhere the user can read: the command runs as them. */
const fsReader = (dir: string): FolderReader => ({
	read: (p) => Promise.resolve(textOf(join(dir, p))),
	names: () => Promise.resolve(readdirSync(dir))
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
		: { schemaFiles: {}, labels: {} };
	const { auiOptions: auiText, labels, ownLabels, schemaPath } = beside;
	// As --hints: options that aren't JSON stop it, rather than a page or report made without them.
	if (auiText !== undefined) {
		const own = parseAui(auiText);
		if (own.invalid)
			throw new Error(
				`${sidecarNames(name).hints}: not JSON. ${own.errors.join(' ')}`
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
	const folderLabels = o.sidecars
		? await folderLabelsOf(path, o.root ?? dir, warnings)
		: [];
	const fromSidecars = sidecarOptions({
		auiOptions: auiText,
		labels,
		ownLabels,
		folderLabels: folderLabels.map((f) => f.text),
		schema: schema?.text,
		schemaFiles: schemaRefs,
		language: o.language,
		names: {
			data: name,
			folderLabels: folderLabels.map((f) => f.path),
			schema: o.schema ? '--schema' : schemaPath
		}
	});
	for (const p of fromSidecars.problems) warnings.push(`${p.name}: ${p.error}`);
	const auiOptions = overFlagOptions(
		fromSidecars.auiOptions,
		o.auiOptions,
		warnings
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
			mode: o.mode,
			fonts: o.fonts,
			brand: o.brand
		},
		warnings
	};
}
