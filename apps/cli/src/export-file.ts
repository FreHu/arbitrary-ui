// Turns a data file on disk, with what lies beside it, into the page the web app's Export button saves:
// the same parsing, the same sidecars, laid together the same way. An agent's own options and CSS
// go over the sidecars'.
import type { NotShown } from '@arbitrary-ui/core/plugins';
import { readAsStated } from '@arbitrary-ui/core/input/read-as-stated';
import { isPlainObject, messageOf } from '@arbitrary-ui/core/infer/guards';
import { unreadDocument } from '@arbitrary-ui/core/input/unread-document';
import { setOwn } from '@arbitrary-ui/core/infer/record';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { loadLanguage, resolvedCatalog } from '@arbitrary-ui/core/i18n/index';
import {
	auiReads,
	layered,
	readAui,
	selectQuery,
	cellReading,
	pathPattern,
	type AuiFile,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { scattersWithoutDots, tablePaths } from '@arbitrary-ui/viewer/report';
import {
	bytesOf,
	folderOfInput,
	modifiedAt,
	nameOf,
	PipedData,
	type DataInput
} from './data-input';
import { hasEmptyList, withFormulaFlags } from './formula-flags';
import { textOf } from './text-input';
import { parseJson, stringify } from '@arbitrary-ui/core/infer/json';
import { unknownNameText } from '@arbitrary-ui/core/infer/closest-name';
import { logItems } from '@arbitrary-ui/core/infer/formats/logs';
import {
	textsOpened,
	unmatchedKeys
} from '@arbitrary-ui/core/infer/unmatched-keys';
import {
	exportedPart,
	masked,
	selectMatches
} from '@arbitrary-ui/core/infer/as-shown';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import { pointAt, type Match } from '@arbitrary-ui/core/infer/jsonpath';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	breakLines,
	brokenValues,
	schemaBreaks,
	type SchemaBreaks,
	type SchemaChecked
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { ownSchema } from '@arbitrary-ui/core/infer/schema/schema';
import {
	parsedFiles,
	schemaFiles
} from '@arbitrary-ui/core/infer/schema/schema-refs';
import {
	parseResponse,
	readingOf,
	type Parsed
} from '@arbitrary-ui/core/infer/wire';
import type { TextReading } from '@arbitrary-ui/core/infer/locate';
import {
	readWithCompanion,
	type Decoded
} from '@arbitrary-ui/core/input/decode';
import { sayFileWarnings } from './say-warnings';
import { schemaLeftOut } from '@arbitrary-ui/core/input/schema-note';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import {
	readBeside,
	type Beside,
	type FolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import {
	FOLDER_AUI,
	sidecarNames,
	THEME_SUFFIX
} from '@arbitrary-ui/core/input/sidecar';
import {
	documentOptions,
	unusedEntryNotes,
	unusedMaskNotes,
	type AuiSources,
	unusedSchemaNotes,
	type OptionSource
} from '@arbitrary-ui/core/input/sidecar-options';
import { pageTitle, type PageSource } from '@arbitrary-ui/viewer/export/page';
import { toldBy, type FileRead } from '@arbitrary-ui/core/input/file-warnings';
import {
	builtInName,
	builtInTheme,
	builtInThemes
} from '@arbitrary-ui/viewer/themes/index';
import { unusedFolderMaskNotes } from '@arbitrary-ui/core/input/folder-masks';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import type { Brand, Fonts } from '@arbitrary-ui/viewer/types';

export interface ReadOptions {
	/** Keeps a read from saying what is wrong with the file: one read before, for places in it alone. */
	quiet?: boolean;
	/** Marks a read whose result is written out: a file that doesn't read then says nothing was exported. */
	forExport?: boolean;
	/** Holds the agent's options, as text: laid over the sidecar options, pattern by pattern. */
	auiText?: string;
	/** Lists --compute's `name=formula` flags: columns added to the data's one table, or to the one `select` picks. */
	compute?: readonly string[];
	/**
	 * Says the command takes --table and writes what the formulas give as data: `table` is where they go when
	 * named, and with nowhere or several places to go the command stops, instead of leaving them out.
	 */
	computeAt?: { table?: string };
	/** Holds a JSONPath query (RFC 9535): the page shows and carries only what it finds. */
	select?: string;
	/** Replaces the one beside the data with a JSON Schema of the data; `$ref`s resolve from `dir`. */
	schema?: { text: string; dir: string };
	/** Read the aui file, CSS and schema beside the data, and the aui.json in its folder. */
	sidecars: boolean;
	/** Holds the UI's language, which the aui files' labels are read in. */
	language: string;
}

export interface ExportOptions extends ReadOptions {
	/** Holds the agent's CSS: after the sidecar CSS, so it wins. */
	css?: string;
	/** Names a built-in theme (`paper`), a `.theme.css` beside the data by its name, or a path to one. */
	theme?: string;
	locale?: string;
	timeZone?: string;
	dates?: 'absolute' | 'relative';
	keys?: 'labels' | 'names';
	colorScheme?: 'light' | 'dark';
	fonts?: Fonts;
	title?: string;
	/** Sets the line under the page: unset, the product's name; `false`, none (see ViewerSettings.brand). */
	brand?: Brand | false;
	/** Names whose license key the product's own line credits (see ViewerSettings.licensee). */
	licensee?: string;
}

export interface Exported {
	doc: PageSource;
	/** Holds what masks hide in the document, for the page's options and schemas to list none of it (PageOptions.hidden). */
	hidden: HiddenValues;
	/** Lists what the reader would see flagged in the app: option errors, a theme not found. */
	warnings: string[];
	/** Lists what is wrong with the files read, said already (ReadDocument.fileWarnings). */
	fileWarnings: string[];
	/** Holds the options written for this file alone, by where they are from: its aui file, --options. */
	own: OwnOptions[];
}

/** Holds the text of options written for one file alone, and where it is from. */
export interface OwnOptions {
	from: string;
	text: string | undefined;
}

/**
 * Reads the --options flag's options, the nearest layer of a document's (AuiLayers.over), adding its mistakes to
 * `warnings`; refuses options that aren't JSON.
 */
export function flagOptions(
	flag: string | undefined,
	warnings: string[]
): AuiFile | undefined {
	if (flag === undefined) return undefined;
	const read = readAui(flag);
	if (read.invalid)
		throw new Error(`--options: not JSON. ${read.errors.join(' ')}`);
	for (const e of [...read.errors, ...unusedSchemaNotes(read.schemas)])
		warnings.push(`--options: ${e}`);
	return read.file;
}

/** Lays the reader's options over a schema's, pattern by pattern. */
function overSchema(
	schemaOptions: AuiOptions = {},
	auiOptions: AuiOptions
): AuiOptions {
	const out: AuiOptions = { ...schemaOptions };
	for (const [pattern, own] of Object.entries(auiOptions))
		setOwn(out, pattern, layered(out[pattern], own) ?? own);
	return out;
}

/**
 * Says which keys of the aui files written for this file alone match nothing in `value`, and which
 * options do nothing where they are, as warning lines: `--options: "amount" (did you mean "Amount"?) matches no field, so its options do nothing.`
 * A folder's aui.json is left out: its keys may be meant for the folder's other files. A markdown
 * file's keys name its blocks, which unmatchedKeys doesn't place: of those, only the masks are checked.
 */
function unmatchedKeyWarnings(
	value: unknown,
	auiOptions: AuiOptions,
	schemaOptions: AuiOptions | undefined,
	files: readonly {
		from: string;
		text: string | undefined;
		/** Holds the options as their writer wrote them, without what flags add: the table check reads these. */
		written?: string;
	}[],
	format: FormatOptions
): string[] {
	if (value instanceof MarkdownDoc)
		return files.flatMap(({ from, text }) =>
			maskWarnings(from, text, value, auiOptions)
		);
	let tables: TablePlace[] | undefined;
	let opened: TablePlace[] | undefined;
	let dotless: ReturnType<typeof scattersWithoutDots> | undefined;
	return files.flatMap((file) => {
		const { from, text } = file;
		const written = 'written' in file ? file.written : text;
		if (text === undefined) return [];
		const read = readAui(text);
		if (read.invalid) return [];
		const unmatched = unmatchedKeys(
			Object.keys(read.file),
			value,
			// The columns the data states are fields too: a Serilog log's level.
			overSchema(schemaOptions, auiOptions)
		).map(
			(k) =>
				`${from}: ${unknownNameText(k)} matches no field, so its options do nothing.`
		);
		const own = written === undefined ? undefined : readAui(written);
		const offTable = Object.entries(
			own?.invalid ? {} : (own?.file ?? {})
		).flatMap(([key, options]) => {
			const set = TABLE_OPTIONS.filter(
				(o) => isPlainObject(options) && o in options
			);
			if (!set.length || !key.startsWith('$') || /[*[\]]/.test(key)) return [];
			const isTable = (t: TablePlace) => t.path === key;
			tables ??= tablePaths(value, auiOptions, schemaOptions);
			// One inside a text of JSON is a table too, as the page opens it.
			if (!tables.some(isTable) && !opened)
				tables = opened = tablePaths(
					textsOpened(value),
					auiOptions,
					schemaOptions
				);
			if (tables.some(isTable)) {
				if (!set.includes('scatter')) return [];
				dotless ??= scattersWithoutDots(
					value,
					auiOptions,
					format,
					schemaOptions
				);
				// A column the table lacks is said with every other option's (unknownColumns).
				const found = dotless.find((d) => d.path === key);
				return found && found.no.why !== 'missing'
					? [
							`${from}: the scatter of ${stringify(key)} ${noDotsText(found, found.no)}`
						]
					: [];
			}
			const fits = tablesNaming(tables, stringify(options));
			const where = tableHint(tables, fits, set.length);
			return [
				`${from}: ${stringify(key)} isn't a table, so ${set.join(', ')} there ${set.length === 1 ? 'does' : 'do'} nothing. ${where}`
			];
		});
		return [...unmatched, ...offTable];
	});
}

/** Says which masks the aui file `from` sets hide nothing in `value`, as warning lines. */
export function maskWarnings(
	from: string,
	text: string | undefined,
	value: unknown,
	auiOptions: AuiOptions
): string[] {
	const masks = Object.entries(readAui(text ?? '').file).flatMap(([k, o]) =>
		o.mask ? [k] : []
	);
	return unusedMaskNotes(masks, value, auiOptions).map((w) => `${from}: ${w}`);
}

/** Says why a scatter draws no dot, and what it needs. */
function noDotsText(
	{ x, y }: { x: string; y: string },
	no: Exclude<
		ReturnType<typeof scattersWithoutDots>[number]['no'],
		{ why: 'missing' }
	>
): string {
	const needs =
		'It needs numbers or dates on the horizontal axis (x), and numbers on the vertical axis (y).';
	switch (no.why) {
		case 'across':
			return `draws no dot: ${stringify(no.column)} holds no numbers or dates. ${needs}`;
		case 'up':
			return `draws no dot: ${stringify(no.column)} holds no numbers. ${needs}`;
		case 'pairs':
			return `draws no dot: no item shown has both ${stringify(x)} and ${stringify(y)}.`;
	}
}

/** Holds a table's place as an options key names it, and its columns. */
type TablePlace = { path: string; columns: string[] };

/** Lists the options that work on a table alone: set on a path that isn't one, they do nothing. */
const TABLE_OPTIONS = [
	'groupBy',
	'period',
	'chart',
	'measure',
	'split',
	'compute',
	'scatter',
	'weekHours'
] as const;

/**
 * Picks the tables whose columns `text` names as whole words (a formula, a groupBy's column), or all
 * of them when it names none: what a column's name settles when there are several tables.
 */
function tablesNaming(tables: TablePlace[], text: string): TablePlace[] {
	const words = new Set(text.match(/[\p{L}\p{N}_]+/gu) ?? []);
	const named = tables.filter((t) => t.columns.some((c) => words.has(c)));
	return named.length ? named : tables;
}

/** Says where options meant for a table should go: the one table that fits, or every table there is. */
function tableHint(
	tables: TablePlace[],
	fits: TablePlace[],
	count: number
): string {
	if (fits.length === 1)
		return `Put ${count === 1 ? 'it' : 'them'} under ${stringify(fits[0].path)}, the table whose columns they name.`;
	if (tables.length)
		return `The tables are at ${tables.map((t) => t.path).join(', ')}.`;
	return 'The file holds no table.';
}

/** Holds the most a GitHub pull request artifact takes, 3.74 MiB, a little under it. */
export const ARTIFACT_BYTES = 3_900_000;

/**
 * Warns of a page too big to publish as a pull request artifact: GitHub answers it with a 503,
 * which reads as an outage rather than as "too big".
 */
export function pageSizeWarning(bytes: number): string | undefined {
	if (bytes <= ARTIFACT_BYTES) return undefined;
	const mib = (bytes / 2 ** 20).toFixed(1);
	return `The page is ${mib} MiB. A GitHub pull request artifact takes 3.74 MiB at most, and GitHub answers a bigger one with a 503. --select keeps a part of the data.`;
}

/** Checks data against a schema's text: what to say of it, and what a page says. `refs`: the files it refers to. */
export function foundIn(
	value: unknown,
	schema: string,
	refs: Record<string, string>
): { lines: string[]; checked: SchemaChecked; notJson?: boolean } {
	let parsed: unknown;
	try {
		parsed = parseJson(schema);
	} catch (e) {
		const unchecked = messageOf(e);
		return {
			lines: breaksText({ breaks: [], more: 0, unchecked }),
			checked: { unchecked },
			notJson: true
		};
	}
	const found = schemaBreaks(value, parsed, parsedFiles(refs));
	const { unchecked } = found;
	return {
		lines: breaksText(found),
		checked:
			unchecked === undefined ? { broken: brokenValues(found) } : { unchecked }
	};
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
	input: DataInput,
	locale?: string
): Promise<{
	text: string;
	auiOptions?: AuiOptions;
	/** Says how the bytes were read as text; unset for a file read from its bytes. */
	decoded?: Decoded;
	misnamed?: boolean;
	/** Says what of a workbook its document leaves out. */
	leftOut?: NotShown;
}> {
	const file = new File([new Uint8Array(bytesOf(input))], nameOf(input), {
		lastModified: modifiedAt(input)
	});
	const dir = folderOfInput(input);
	const beside = (name: string) =>
		Promise.resolve(
			dir === undefined ? undefined : textOf(join(dir, name)) || undefined
		);
	// An exported page or report holds every item: it has no Read all.
	const read = await readWithCompanion(file, beside, locale, { whole: true });
	// A page or report of a file that couldn't be read would only say so: stop instead.
	if (read.error !== undefined)
		throw new Error(`${file.name}: couldn't read it. ${read.error}`);
	return {
		text: read.decoded.text,
		auiOptions: read.auiOptions,
		...(!read.value && { decoded: read.decoded }),
		misnamed: read.misnamed,
		leftOut: read.leftOut
	};
}

export const readData = async (input: DataInput, locale?: string) =>
	(await readDataFile(input, locale)).text;

/**
 * Lists every part of `value` that `query` finds, in the RFC's order, on the values as `auiOptions` mask
 * them, each as read (selectMatches). A query that isn't JSONPath stops it with a
 * caret under where it went wrong, and so does one that finds nothing. `from` names where the
 * query came from in errors.
 */
export function queryMatches(
	value: unknown,
	query: string,
	name: string,
	from: string,
	auiOptions: AuiOptions | undefined
): Match[] {
	const r = selectMatches(value, query, auiOptions);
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

/**
 * Picks the table --compute adds its columns to, as an options key: the part `select` finds when it
 * finds one, else the data's one table. With several tables and no `select`, warns with their paths
 * and takes `$`, where a formula adds nothing unless the document is itself the table; for a command
 * that writes the values as data (`at`), that throws.
 */
function computeTarget(
	value: unknown,
	auiOptions: AuiOptions,
	schemaOptions: AuiOptions | undefined,
	select: string | undefined,
	name: string,
	warnings: string[],
	/** Holds the formulas --compute gives, whose column names pick the table among several. */
	formulas: readonly string[] = [],
	at?: ReadOptions['computeAt']
): string {
	if (at?.table !== undefined) return at.table;
	if (select !== undefined) {
		const found = queryMatches(value, select, name, '--select', auiOptions);
		return found.length === 1 ? pathPattern(found[0].path) : '$';
	}
	const tables = tablePaths(logItems(name, value), auiOptions, schemaOptions);
	const reading = tablesNaming(tables, formulas.join(' '));
	if (reading.length === 1) return reading[0].path;
	const problem = tables.length
		? `--compute: ${name} holds ${tables.length} tables (${tables.map((t) => t.path).join(', ')}). Pick one with ${at ? '--table' : '--select'}.`
		: `--compute: ${name} holds no table to add a column to.`;
	const empty = !tables.length && hasEmptyList(value);
	if (at && !empty) throw new Error(problem);
	warnings.push(
		empty
			? `${name}: its lists are empty, so --compute adds no column.`
			: problem
	);
	return '$';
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
	/** Says how the text was read where its format leaves a choice, for finding places in it (readingOf). */
	reading: TextReading;
	auiOptions: AuiOptions;
	/** Says where each of the aui files' options comes from, before --options (mergedAui). */
	sources: AuiSources;
	/** Holds the schema an aui file names, where that is the one in use. */
	schemaNamed?: { path: string; from: OptionSource };
	/** Holds a schema's options and a YAML file's comments, beneath `options`. */
	schemaOptions?: AuiOptions;
	schema?: { text: string; dir: string };
	schemaRefs: Record<string, string>;
	css?: string;
	/** Lists option errors and schema files not found. */
	warnings: string[];
	/** Holds what reading the file told of it, and fileWarnings the lines said of it (sayFileWarnings). */
	fileRead: FileRead;
	fileWarnings: string[];
	/** Holds the options written for this file alone, by where they are from. */
	own: OwnOptions[];
}

/**
 * Stops on an aui file that isn't JSON, as on such --options: its masks aren't known, so what it hides would
 * go out in a page, a report or an answer.
 */
export function stopOnUnread(
	files: readonly { name?: string; path?: string; text: string | undefined }[]
) {
	for (const { path, name = basename(path ?? ''), text = '' } of files)
		if (!auiReads(text))
			throw new Error(`${name}: not JSON. ${readAui(text).errors.join(' ')}`);
}

/** Reads the `aui.json` in the folder of each of `paths`, each folder once, by its full path. */
export function folderAuiOf(paths: readonly string[]): FolderAui[] {
	return [...new Set(paths.map((p) => join(dirname(p), FOLDER_AUI)))].flatMap(
		(path) => {
			const text = textOf(path);
			return text === undefined ? [] : [{ path, text }];
		}
	);
}

/** Reads a folder on disk. A `$ref` may reach anywhere the user can read: the command runs as them. */
export const fsReader = (dir: string): FolderReader => ({
	read: (p) => Promise.resolve(textOf(join(dir, p)))
});

/** Reads a file's bytes by its path from `dir`; undefined where there is no such file. */
const bytesIn = (dir: string) => (path: string) => {
	const full = join(dir, path);
	const file = statSync(full, { throwIfNoEntry: false })?.isFile();
	return Promise.resolve(file ? new Uint8Array(readFileSync(full)) : undefined);
};

/** Says why nothing is written of a data file that doesn't read, then what its parser says. */
export const notExported = (name: string, e: unknown, text: string) =>
	new Error(`${unreadDocument(name, messageOf(e), text)}\n${messageOf(e)}`, {
		cause: e
	});

export async function readDocument(
	input: DataInput,
	o: ReadOptions,
	locale?: string
): Promise<ReadDocument> {
	const name = nameOf(input);
	const folder = folderOfInput(input);
	// A theme named for piped data is looked for where the command runs.
	const dir = folder ?? process.cwd();
	const sidecars = o.sidecars && folder !== undefined;
	const warnings: string[] = [];
	const {
		text,
		auiOptions: fileOptions,
		decoded,
		misnamed,
		leftOut
	} = await readDataFile(input, locale);
	// A file read from its bytes (no `decoded`) is its document as JSON, whatever its name says.
	const readBy = decoded && name;
	let first: Parsed;
	try {
		first = parseResponse(text, readBy);
	} catch (e) {
		if (o.forExport) throw notExported(name, e, text);
		throw new Error(`${name}: couldn't read it. ${messageOf(e)}`, { cause: e });
	}
	if (input instanceof PipedData) input.readAs(first.value, text);

	// Takes the caller's schema, else what lies beside the data.
	const beside: Beside = sidecars
		? await readBeside(fsReader(dir), name, text, {
				schema: !o.schema
			})
		: { schemaFiles: {} };
	const { auiText, folderAuiText, schemaPath } = beside;
	const folders = sidecars ? folderAuiOf([join(dir, name)]) : [];
	stopOnUnread([{ name: sidecarNames(name).aui, text: auiText }, ...folders]);
	// Neither: the one its format comes with.
	const schemaText = ownSchema(beside.schema, first.schema);
	const schema =
		o.schema
		?? (schemaText === undefined
			? undefined
			: { text: schemaText, dir: dirname(join(dir, schemaPath ?? name)) });
	const schemaRefs = o.schema
		? await schemaFiles(o.schema.text, (p) => {
				return Promise.resolve(textOf(join(o.schema!.dir, p)));
			})
		: beside.schemaFiles;
	for (const f of folders) {
		const files = readdirSync(dirname(f.path));
		warnings.push(
			...unusedEntryNotes(f, files),
			...(await unusedFolderMaskNotes(f, files, bytesIn(dir), name, locale))
		);
	}
	/** Lays the options over what a reading of the text states: `said` lists what they say wrong. */
	const optionsOf = (parsed: Parsed) => {
		const said: string[] = [];
		const optionsWith = (flag: string | undefined, warned: string[]) =>
			documentOptions({
				aui: auiText,
				folders,
				schema: schema?.text,
				schemaFiles: schemaRefs,
				language: o.language,
				names: {
					data: name,
					schema: o.schema ? '--schema' : schemaPath
				},
				comments: parsed.comments,
				fileOptions,
				over: flagOptions(flag, warned)
			});
		const compute = o.compute?.length ? o.compute : undefined;
		// The masks --options gives count too: --select runs on the values as they show.
		const given = compute && optionsWith(o.auiText, []);
		const flagText =
			given && compute
				? withFormulaFlags(
						o.auiText,
						compute,
						computeTarget(
							parsed.value,
							given.auiOptions,
							given.schemaOptions,
							o.select,
							name,
							said,
							compute,
							o.computeAt
						)
					)
				: o.auiText;
		const fromFlag: string[] = [];
		const { auiOptions, schemaOptions, sources, problems } = optionsWith(
			flagText,
			fromFlag
		);
		said.unshift(...problems.map((p) => `${p.name}: ${p.error}`));
		said.push(...fromFlag);
		return { auiOptions, schemaOptions, sources, flagText, said };
	};
	const { parsed, auiOptions, schemaOptions, sources, flagText, said } =
		readAsStated(text, readBy, optionsOf, first);
	warnings.push(...said);
	const cells = cellReading(auiOptions);
	const own = [
		{ from: sidecarNames(name).aui, text: auiText },
		{ from: '--options', text: flagText, written: o.auiText }
	];
	warnings.push(
		...unmatchedKeyWarnings(parsed.value, auiOptions, schemaOptions, own, {
			locale
		})
	);
	const fileRead: FileRead = {
		decoded,
		misnamed,
		leftOut,
		...toldBy(parsed, auiOptions),
		headerStated: auiOptions.$?.header !== undefined,
		schema: schemaLeftOut(
			// A schema given, or the data asked for alone: the one named for it isn't wanted.
			{
				name,
				text: o.sidecars && !o.schema && decoded ? text : '',
				...(!o.schema && { auiText, folderAuiText })
			},
			{
				schema: o.schema?.text ?? beside.schema,
				schemaPath: o.schema ? '--schema' : schemaPath,
				schemaFiles: schemaRefs
			},
			{ alone: folder === undefined }
		)
	};
	return {
		fileRead,
		fileWarnings: o.quiet ? [] : sayFileWarnings(name, fileRead, locale),
		own,
		name,
		dir,
		text,
		parsed,
		reading: readingOf(parsed, cells),
		auiOptions,
		sources,
		...(beside.schemaBy
			&& schemaPath !== undefined && {
				schemaNamed: {
					path: schemaPath,
					from: {
						...beside.schemaBy,
						file:
							beside.schemaBy.kind === 'own'
								? sidecarNames(name).aui
								: join(dir, FOLDER_AUI)
					}
				}
			}),
		schemaOptions,
		schema,
		schemaRefs,
		css: beside.css,
		warnings
	};
}

export async function exportFile(
	input: DataInput,
	o: ExportOptions
): Promise<Exported> {
	// The page carries its language's words alone: they must have loaded.
	await loadLanguage(o.language);
	const read = await readDocument(input, o, o.locale ?? o.language);
	const { name, dir, parsed, auiOptions, schemaOptions, schema, schemaRefs } =
		read;
	const warnings = [...read.warnings];
	const css = [read.css, o.css].filter((c) => c?.trim()).join('\n');

	// Finds where the data as written breaks the schema: the page flags it, its plain copy counts it, and
	// the caller hears it here. A JSON-lines log's levels are numbers there, not the names the page shows.
	const found = schema && foundIn(parsed.value, schema.text, schemaRefs);
	// A schema that doesn't parse is already a warning.
	if (found && !found.notJson) warnings.push(...found.lines);

	// Takes --select, else the select option: the page carries only what it finds, masked.
	const markdown = parsed.value instanceof MarkdownDoc;
	const query = o.select ?? selectQuery(auiOptions, markdown);
	if (query !== undefined && markdown)
		throw new Error(
			`--select: ${name} is markdown, which shows whole: select its parts with arbitrary-ui select.`
		);
	const part = exportedPart(
		parsed.value,
		auiOptions,
		[],
		query === undefined
			? undefined
			: queryMatches(
					parsed.value,
					query,
					name,
					o.select === undefined ? '"$".select' : '--select',
					auiOptions
				),
		schemaOptions
	);

	const hidden = new HiddenValues();
	hidden.add(parsed.value, masked(parsed.value, auiOptions));
	return {
		hidden,
		fileWarnings: read.fileWarnings,
		own: read.own,
		doc: {
			title: o.title ?? pageTitle(auiOptions, fileStem(name)),
			fileName: name,
			read: read.fileRead,
			...part,
			log: !!parsed.log,
			schemaOptions,
			// The schema describes the whole file: the page would flag the part against it.
			schema: query === undefined ? schema?.text : undefined,
			schemaChecked: query === undefined ? found?.checked : undefined,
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
			brand: o.brand,
			licensee: o.licensee
		},
		warnings
	};
}
