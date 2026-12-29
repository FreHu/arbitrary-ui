import { listOf, t } from '../i18n/language.svelte';
import { parseJson } from './json';
import {
	asCellsReason,
	looksDelimited,
	lineCounter,
	parseDelimited,
	placedAt,
	problemsOfAll,
	quoteProblems,
	readsAsProse,
	tableOptions,
	typedRows,
	unreadColumns,
	valueOptionsOf,
	type CsvProblems,
	type ReadOptions
} from './formats/csv';
import { readSections } from './formats/csv-sections';
import { rebasedParts, type TablePart } from './table-parts';
import { blocksOf, type Block } from './formats/csv-blocks';
import { gridOf, readsAsGrid } from './formats/csv-grid';
import { GRID_ROW } from './column-letters';
import {
	bracketedOf,
	recordNames,
	type Bracketed
} from './formats/csv-bracketed';
import { isPlainObject } from './guards';
import {
	parseLog,
	type CutLine,
	jsonLogOptions,
	type LogFormat,
	type ParsedLog
} from './formats/logs';
import { parseYaml, readYaml, yamlComments } from './formats/yaml';
import { jsonDuplicates, type DuplicateKey } from './duplicates';
import {
	EACH,
	layered,
	pathPattern,
	rootPattern,
	type AuiOptions,
	type Path
} from './aui';
import { columnKey } from './shape';
import { textsAsWritten } from './texts-as-written';
import {
	readStrings,
	statesWriting,
	type SourceOptions,
	type UnreadColumn
} from './source-strings';
import { isMarkdownName, parseMarkdown, type MarkdownDoc } from './markdown';
import { placeBlockOptions } from './markdown/markdown-options';
import { fileTypeOf } from '../plugins';
import { extensionOf } from '../input/file-name';
import { isDataName, isXmlOrCsvName, readerKindOf } from './file-names';
import { reordersAsKeys } from './keys';
import { complexityOf, TooComplexError } from './formats/too-complex';
import { hasXmlDeclaration, looksXml, parseXml } from './formats/xml';
import { readToken, type Token } from './formats/token';
import { tokenSchema } from './formats/token-schema';
import { statedUnits } from './formats/stated-units';
import { testReportOptions } from './formats/test-reports';
import { looksToml, readToml, tomlComments } from './formats/toml';
import type { TextFormat, TextReading } from './locate';
import { keepingSpellings } from './values/written-digits';

/** Matches guards some APIs put before JSON so a <script> tag can't run it: Google's `)]}'`, `for(;;);`, `while(1);`. */
const GUARD =
	/^\s*(?:\)\]\}'|for\s*\(\s*;\s*;\s*\)\s*;|while\s*\(\s*1\s*\)\s*;)/;
/** Matches a chunk size: hex in HTTP chunked encoding (Reddit), decimal in Google's batchexecute. */
const SIZE = /^[0-9a-f]+$/i;

export interface Parsed {
	value: unknown;
	/** Marks JSON read from inside a wrapping: a guard, chunks, a value per line. */
	unwrapped?: true;
	/** Tells how the JSON was wrapped, when the file's name doesn't already say so. */
	framing?: string;
	/** Marks text read as YAML. */
	yaml?: boolean;
	/** Marks text read as TOML: by its file's name, or as it looks (looksToml). */
	toml?: boolean;
	/**
	 * Holds the options the text states itself, under the schema's and the reader's: a YAML or XML file's
	 * comments as descriptions of the keys they sit above (see yamlComments, tomlComments); a CSV's or markdown
	 * table's headings and decimals as written (tableOptions); a log's level and field names (jsonLogOptions).
	 */
	comments?: AuiOptions;
	/** Marks text read as CSV or TSV, split by this. */
	csv?: string;
	/** Marks text read as a log, in this format. */
	log?: LogFormat;
	/** Marks text read as markdown, by its file's name: `value` is a MarkdownDoc. */
	markdown?: boolean;
	/**
	 * Holds a JSON Schema the format itself comes with, as text: what the document is shown and checked with
	 * where the reader has none of their own (ownSchema).
	 */
	schema?: string;
	/** Marks text that is a JSON Web Token alone: `value` holds its header and payload (readToken). */
	token?: Token;
	/** Marks text read as XML (see parseXml); `comments` are its comments. */
	xml?: boolean;
	/** Lists the keys written twice or more in one object of the JSON or YAML text: `value` holds the last of each. */
	duplicates?: DuplicateKey[];
	/** Holds what in a CSV's text a reader should be told about: stray quotes, rows wider than the header. */
	csvProblems?: CsvProblems;
	/** Lists the columns with cells that don't read as the file is stated to write them (ReadOptions.sourceLocale). */
	unread?: UnreadColumn[];
	/** Holds an XML file's document with its numbers as the text they are, where its options say how they are written. */
	texts?: unknown;
	/** Lists the records of a JSON-lines log that stop partway (ParsedLog.cut). */
	cutLines?: CutLine[];
	/**
	 * Lists where a CSV's tables are, when it reads as more than rows: several tables, or one with the
	 * file's totals after it. None, no field.
	 */
	tables?: TablePart[];
}

/** Reads the value of a text again with how its numbers are spelled remembered beside it (spellingAt). */
export const parseSpelled = (text: string, format: TextFormat): unknown =>
	keepingSpellings(() => {
		if (format === 'yaml') return parseYaml(text);
		return format === 'toml' ? readToml(text) : parseResponse(text).value;
	});

/**
 * Gives how `parsed` was read where its format leaves a choice, for finding places in its text as the
 * read found them, and reading it again once changed (locate, pathAt, editValue): the `options` the read
 * was asked for, with `header: false` for a CSV read without a header.
 */
export function readingOf(
	parsed: Pick<Parsed, 'csvProblems'>,
	{ header, sourceLocale, decimalMarks, versions, lists }: ReadOptions = {}
): TextReading {
	const first = parsed.csvProblems?.noHeader ? false : header;
	return {
		...(first !== undefined && { header: first }),
		...(sourceLocale !== undefined && { sourceLocale }),
		...(decimalMarks && { decimalMarks }),
		...(versions && { versions }),
		...(lists && { lists })
	};
}

/**
 * Decides whether `r.value` is its text read as bare JSON (parseJson), nothing unwrapped or converted:
 * then the text alone stands for the value, a far cheaper copy to hand a worker.
 */
export const isPlainJson = (r: Parsed) =>
	!r.unwrapped
	&& textsAsWritten(r.value) === r.value
	&& !r.yaml
	&& !r.toml
	&& !r.csv
	&& !r.log
	&& !r.markdown
	&& !r.xml
	&& typeof r.value === 'object'
	&& r.value !== null;

const JSON_START = /^\s*[[{]/;
/** Matches a YAML directive (`%YAML 1.2`): text that says it is YAML, as `<?xml` says XML. */
const YAML_DIRECTIVE = /^\s*%YAML[ \t]/;

/** Matches source code: shown as its text, never read as data (YAML would take `a: b` in it for a field). */
const CODE_NAME =
	/\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|bash|zsh|ps1|psm1|bat|cmd|css|s[ac]ss|less|html?|svelte|vue|sql|lua|r|pl|scala|dart|ex|exs|clj|hs|ml|fs|zig|nim|graphql|gql|proto|gradle|tf|hcl)$/i;

/** Tells whether a name is source code (`app.js`, `build.sh`): its text shows as code, not read as data. */
export const isCodeFile = (name: string) => CODE_NAME.test(name);

/** Matches a name with an extension: `notes.txt`. A captured response's (`orders`) has none. */
const EXTENSION = /\.[^./\\]+$/;
/** Matches text files that go without one. */
const TEXT_NAME =
	/(?:^|[/\\])(?:LICEN[CS]E|COPYING|README|NOTICE|AUTHORS|CONTRIBUTORS|CHANGELOG)$/i;

/** Tells whether a file is named as text, not data: `notes.txt`, `info.nfo`, `LICENSE`. */
const isTextName = (name: string) =>
	!isDataName(name) && (EXTENSION.test(name) || TEXT_NAME.test(name));

/** Reads a text that is a token alone, with the schema of what tokens hold; undefined for any other. */
function asToken(text: string): Parsed | undefined {
	const read = readToken(text);
	return read && { ...read, unwrapped: true, schema: tokenSchema() };
}

/**
 * Reads a file whose name doesn't say it holds data (`notes.txt`, `info.nfo`, `LICENSE`): data only when
 * it plainly is (JSON, a log, TOML with a table or a value over lines, CSV, well-formed XML), else its text. Never YAML, which takes any
 * line with a colon for a field, and never an error.
 */
function readText(text: string, options: ReadOptions): Parsed {
	const token = asToken(text);
	if (token) return token;
	try {
		return parseFramed(text);
	} catch {
		// Not JSON: the stricter readings below, else the text itself.
	}
	// XML before the log guess, as parseAny tries them.
	if (looksXml(text))
		try {
			return readXml(text, options);
		} catch {
			// Not well-formed: a log or text.
		}
	const log = parseLog(text);
	if (log) return readLog(log);
	if (looksToml(text)) return readTomlText(text);
	if (looksDelimited(text)) return readDelimited(text, options);
	return asText(text);
}

/**
 * Tells whether a file reads as text rather than data, so two of them compare as texts: markdown,
 * source code (`app.ts`), or a text file (`notes.txt`, `LICENSE`) that isn't plainly data inside.
 */
export function readsAsText(name: string, text: string): boolean {
	if (isMarkdownName(name) || isCodeFile(name)) return true;
	if (!isTextName(name)) return false;
	return typeof readText(text, {}).value === 'string';
}

/** Shows text as the text it is. */
const asText = (text: string): Parsed => ({
	value: text,
	comments: { $: { format: 'text' } }
});

/**
 * Reads text as JSON, framed as `parseFramed` reads it, else a log (see parseLog), else TOML that
 * looks it (looksToml), else CSV or TSV,
 * else its text. Text that opens like JSON or like XML and doesn't parse gets the parser's error:
 * it is being typed. Not a file named as a log, whose lines may open with a bracket. So does a file named as JSON (`orders.json`) that isn't.
 *
 * YAML by its file's name (`.yaml`) or its directive (`%YAML 1.2`), never guessed: YAML takes any
 * line with a colon for a field, so that text reads as YAML proves nothing. Markdown only by its
 * file's name (`.md`). XML by its file's name, its declaration
 * (`<?xml`), or text that opens with a tag. A file named as text (`notes.txt`, `LICENSE`) is its
 * text unless it plainly is data (readText).
 *
 * A file too complex to read (an alias bomb, nesting deeper than the parser follows) throws a
 * TooComplexError, whatever the parser's own error was.
 *
 * `options` says how a table's cells read (ReadOptions): the reader's words for a missing value.
 */
export function parseResponse(
	text: string,
	name?: string,
	options: ReadOptions = {}
): Parsed {
	try {
		return withTextsRead(parseAny(text, name, options), options);
	} catch (e) {
		const complexity = complexityOf(e);
		throw complexity ? new TooComplexError(complexity, e) : e;
	}
}

/**
 * Reads the texts of a parsed document as its file is stated to write numbers and dates (readStrings). Not those of
 * a table's cells, read so already, nor a markdown file's, nor of a text shown as it is.
 */
export function withTextsRead(r: Parsed, options: SourceOptions): Parsed {
	if (
		!statesWriting(options)
		|| r.csv
		|| r.markdown
		|| r.token
		|| typeof r.value !== 'object'
	)
		return r;
	const { texts, ...typed } = r;
	const read = readStrings(r.value, options, texts);
	if (!read) return typed;
	return withOptions(
		{
			...typed,
			value: read.value,
			...(read.unread.length && { unread: read.unread })
		},
		underOptions(read.options, r.comments ?? {})
	);
}

/** Reads `text` as parseResponse says, with each parser's own errors. */
function parseAny(
	text: string,
	name: string | undefined,
	options: ReadOptions
): Parsed {
	let kind = name ? readerKindOf(name) : undefined;
	if (kind === 'xml' && name && isXmlOrCsvName(name) && !looksXml(text))
		kind = 'delimited';
	if (kind === 'markdown') return readMarkdown(text, options);
	if (kind === 'xml') return readXml(text, options);
	// TOML by its file's name: its errors are TOML's own. Without the name, only text that looks it
	// (looksToml) reads as TOML: `a = 1` stays text.
	if (kind === 'toml') return readTomlText(text);
	// Named as CSV or TSV: read as one, a ragged row or two allowed (readsAsDelimitedFile), or as
	// several tables (sectionsOf, bracketedOf, blocksOf); else as its grid of cells, with why it isn't a
	// table.
	if (kind === 'delimited')
		return readsAsGrid(text) ? readGrid(text) : readDelimited(text, options);
	// A plugin's text file: its text, for the plugin's own value kinds to recognize.
	const type = name ? fileTypeOf(name) : undefined;
	if (type && !type.document) return { value: text };
	// Source code: its text, which shows as code; read as data, YAML would make fields of it.
	if (name && isCodeFile(name))
		return {
			value: text,
			comments: {
				$: {
					format: 'code',
					language: extensionOf(name)
				}
			}
		};
	if (hasXmlDeclaration(text)) return readXml(text, options);
	if (kind === 'yaml' || YAML_DIRECTIVE.test(text)) return readYamlFile(text);
	if (name && isTextName(name)) return readText(text, options);
	const token = kind === 'log' ? undefined : asToken(text);
	if (token) return token;
	try {
		return parseFramed(text, kind === 'log');
	} catch (e) {
		// Before the log guess: logfmt reads `<Item Name="a" Value="b" />` lines as key=value pairs,
		// and no log format opens with a tag (syslog's `<34>` is a number).
		if (looksXml(text) && kind !== 'json') return readXml(text, options);
		// Before the JSON guard: JSON-lines logs open with `{`, and a half-typed document never
		// has most of its lines whole JSON objects.
		const log = parseLog(text);
		if (log) return readLog(log);
		// Before the JSON guard: a TOML file may open with its first table, `[package]`.
		if (kind !== 'json' && looksToml(text)) return readTomlText(text);
		// A log is no JSON half typed: Maven, Laravel and dmesg open their lines with a bracket.
		if (kind === 'json' || (kind !== 'log' && JSON_START.test(text))) throw e;
		if (looksDelimited(text)) return readDelimited(text, options);
		return asText(text);
	}
}

/** Reads TOML text, its comments describing their keys, as YAML's do. */
export function readTomlText(text: string): Parsed {
	return withOptions(
		{ value: readToml(text), toml: true },
		text.includes('#') ? tomlComments(text) : {}
	);
}

/**
 * Reads a file named as YAML: as JSON when it is (YAML's superset reading would round big integers),
 * else as YAML, its errors YAML's own. A document that is one scalar shows as its text.
 */
function readYamlFile(text: string): Parsed {
	try {
		return parseFramed(text);
	} catch {
		// Not JSON: YAML, which says what's wrong in its own terms.
	}
	const { value, duplicates } = readYaml(text);
	if (typeof value !== 'object' || value === null) return asText(text);
	return noting(
		withOptions(
			{ value, yaml: true },
			text.includes('#') ? yamlComments(text) : {}
		),
		duplicates
	);
}

/**
 * Reads a markdown file, its tables' headings as written: they were written for readers. A CSV in a
 * fenced block keeps its headings as a CSV file does.
 */
function readMarkdown(text: string, options: ReadOptions): Parsed {
	let doc = parseMarkdown(text, options);
	// A key may name a block (`$.blocks.sales`): its place is known once the file is read.
	const marks = placedMarks(options.decimalMarks, doc);
	if (marks) doc = parseMarkdown(text, { ...options, decimalMarks: marks });
	const unread: UnreadColumn[] = [];
	const auiOptions = doc.blocks.map((b, i) => {
		if (b.kind === 'table') {
			const rows = ['blocks', i, 'rows'];
			unread.push(...unreadColumns(rows, b));
			const stated = tableOptions(rows, b, () => true);
			// The document's value goes into exported pages, masked: no cell of it stays beside.
			delete b.unread;
			delete b.readings;
			delete b.marks;
			return stated;
		}
		if (b.kind === 'data' && b.unread) {
			unread.push(...unreadUnder(b, ['blocks', i, 'value']));
			delete b.unread;
		}
		// A block of data states its options as its file would; they move under the block.
		if (b.kind === 'data' && b.comments) {
			const under = ['blocks', i, 'value'];
			const out: AuiOptions = {};
			for (const [pattern, fieldOptions] of Object.entries(b.comments))
				for (const p of rootPattern(pattern, under, () => b.value))
					out[p] = fieldOptions;
			return out;
		}
		return {};
	});
	return withOptions(
		{ value: doc, markdown: true, ...(unread.length && { unread }) },
		Object.assign({}, ...auiOptions)
	);
}

/** Moves the keys that name a markdown file's block to its place; undefined where none does. */
function placedMarks(
	marks: ReadOptions['decimalMarks'] = {},
	doc: MarkdownDoc
): ReadOptions['decimalMarks'] {
	const own: AuiOptions = Object.fromEntries(
		Object.entries(marks).map(([key, sourceDecimalSeparator]) => [
			key,
			{ sourceDecimalSeparator }
		])
	);
	const placed = placeBlockOptions(own, doc);
	return placed === own
		? undefined
		: Object.fromEntries(
				Object.entries(placed).map(([key, o]) => [
					key,
					o.sourceDecimalSeparator!
				])
			);
}

/** Reads a log as its rows, with the options it states (jsonLogOptions). */
const readLog = (log: ParsedLog): Parsed =>
	withOptions(
		{
			value: log.rows,
			log: log.format,
			...(log.cut && { cutLines: log.cut })
		},
		log.options
	);

/** Adds to `r` the options its text states, when it states any. */
const withOptions = (r: Parsed, auiOptions: AuiOptions): Parsed =>
	Object.keys(auiOptions).length ? { ...r, comments: auiOptions } : r;

/** Lays `over` on `under` key by key, and option by option where both set a key (layered). */
function underOptions(under: AuiOptions, over: AuiOptions): AuiOptions {
	const out = { ...under };
	for (const [key, options] of Object.entries(over))
		out[key] = layered(out[key], options) ?? options;
	return out;
}

/** Reads XML, with what its comments say over what its format states (a test report's table). */
export function readXml(text: string, options: SourceOptions = {}): Parsed {
	const { value, comments } = parseXml(text);
	// XML types nothing: where the file states how it writes numbers, they are read from their texts.
	const texts = statesWriting(options)
		? parseXml(text, { numbers: false }).value
		: undefined;
	return withOptions(
		{ value, xml: true, ...(texts !== undefined && { texts }) },
		underOptions(testReportOptions(value), comments)
	);
}

/**
 * Reads a response body as JSON, also when it's guarded (`)]}'`), still in HTTP chunked encoding
 * (Reddit's Matrix sync), streamed one value per line, or with a size line before each chunk
 * (Google batchexecute). Several values come back as a list. `linesNamed`: the file's name says it
 * holds a value per line (`.jsonl`, `.ndjson`, a log), so reading it so goes unsaid.
 */
function parseFramed(text: string, linesNamed = false): Parsed {
	try {
		return json(text);
	} catch (e) {
		const guard = GUARD.exec(text);
		let body = guard ? text.slice(guard[0].length) : text;
		const framing = guard
			? [t('wire.afterGuard', { guard: guard[0].trim() })]
			: [];
		const done = (r: Parsed): Parsed => ({
			...r,
			unwrapped: true,
			...(framing.length && { framing: listOf(framing, 'unit') })
		});
		if (guard)
			try {
				return done(json(body));
			} catch {
				// Guarded and framed, like batchexecute.
			}
		const joined = dechunk(body);
		if (joined !== undefined) {
			framing.push(t('wire.httpChunks'));
			body = joined;
			try {
				return done(json(body));
			} catch {
				// Chunks holding a value per line.
			}
		}
		const lines = body
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);
		if (lines.length < 2) throw e;
		const sized =
			lines.some((l) => SIZE.test(l)) && lines.some((l) => !SIZE.test(l));
		const values: unknown[] = [];
		// Each value's repeated keys, paths from that value: its line's text is all that has them.
		const found: DuplicateKey[][] = [];
		for (const l of lines) {
			if (sized && SIZE.test(l)) continue;
			try {
				const value = parseJson(l);
				values.push(value);
				found.push(jsonDuplicates(l, value));
			} catch {
				throw e;
			}
		}
		if (sized) framing.push(t('wire.sizePrefixed'));
		else if (!linesNamed) framing.push(t('wire.valuePerLine'));
		if (values.length === 1)
			return done(noting({ value: values[0] }, found[0]));
		const duplicates = found.flatMap((ds, i) =>
			ds.map((d) => ({ ...d, path: [i, ...d.path] }))
		);
		// Objects one per line are what loggers write: read as a JSON-lines log, with the options
		// its levels state.
		if (!sized && values.every(isPlainObject)) {
			return noting(
				withOptions(
					{ ...done({ value: values }), log: 'json' as const },
					jsonLogOptions(values)
				),
				duplicates
			);
		}
		return done(noting({ value: values }, duplicates));
	}
}

/** Reads JSON or JSONC (parseJson), with the keys it repeats and the options its format states (statedUnits, testReportOptions). */
function json(text: string): Parsed {
	const value = parseJson(text);
	return noting(
		withOptions(
			{ value },
			{
				...statedUnits(value),
				...testReportOptions(value)
			}
		),
		jsonDuplicates(text, value)
	);
}

/**
 * Reads CSV or TSV text: its rows, with the options its header and decimals state and what is out of
 * place. Details written before the table (a bank statement's account and balances), a summary row
 * first (a settlement's total), or totals or notes after it (a broker's disclaimers) make it a
 * record: the details by name, the summary, the rows, the totals and the notes each under a field. A
 * header with no rows names its columns, so the empty table shows its headings. A statement keyed by
 * section reads as its tables, each under its title (readSections).
 */
function readDelimited(text: string, options: ReadOptions): Parsed {
	const sections = readSections(text, options);
	if (sections)
		return withOptions(
			{
				value: sections.value,
				csv: sections.delimiter,
				tables: sections.tables,
				...(sections.unread.length && { unread: sections.unread }),
				...(sections.problems && { csvProblems: sections.problems })
			},
			sections.options
		);
	const bracketed = bracketedOf(text);
	if (bracketed) return readBracketed(text, bracketed, options);
	const blocks = blocksOf(text);
	if (blocks) return readBlocks(text, blocks, options);
	const read = parseDelimited(text, options);
	const {
		details,
		table,
		notes,
		notesKey,
		totals,
		totalsKey,
		summary,
		summaryKey
	} = read;
	const rows = table ? [table] : [];
	const stated = {
		...tableOptions(rows, read, readsAsProse),
		// The totals' columns show as the rows' do.
		...(totals && totalsKey && tableOptions([totalsKey], read, readsAsProse))
	};
	const unread = unreadColumns(rows, read);
	// The header's order, where records alone wouldn't keep it: no rows, or a heading such as `2025`.
	if ((!read.rows.length && read.names.length) || reordersAsKeys(read.names))
		stated[pathPattern(rows)] = {
			...stated[pathPattern(rows)],
			columns: read.names.map(columnKey)
		};
	return withOptions(
		{
			value: table
				? {
						...details,
						...(summary && summaryKey && { [summaryKey]: summary }),
						[table]: read.rows,
						...(totals && totalsKey && { [totalsKey]: totals }),
						...(notes && notesKey && { [notesKey]: notes })
					}
				: read.rows,
			csv: read.delimiter,
			...(unread.length && { unread }),
			...(read.problems ? { csvProblems: read.problems } : {}),
			// The file's totals show as the table's footer.
			...(table
				&& totals
				&& totalsKey && {
					tables: [
						{
							at: [],
							rows: [table],
							totals: [totalsKey],
							size: read.rows.length
						}
					]
				})
		},
		stated
	);
}

/**
 * Reads a file named as CSV that is no table as its grid (gridOf): a record per row, its cells under
 * their column letters, in order. Says why it isn't a table, by the grid's row of the first line that
 * doesn't fit.
 */
function readGrid(text: string): Parsed {
	const { records, columns, delimiter } = gridOf(text);
	const { row, ...reason } = asCellsReason(text);
	const at =
		reason.line === undefined
			? -1
			: records.findIndex((r) => r[GRID_ROW] === reason.line);
	return withOptions(
		{
			value: records,
			csv: delimiter,
			csvProblems: {
				asCells: row === undefined || at < 0 ? reason : { ...reason, row: at }
			}
		},
		{ [pathPattern([])]: { columns: columns.map(columnKey) } }
	);
}

/**
 * Gives the problems of one table of a CSV, read from its own text (`read`), by their lines in the whole
 * text, which `lines` counts table after table: this one starts at `start`, its rows are `under` a path.
 */
function partProblems(
	lines: ReturnType<typeof lineCounter>,
	start: number,
	{ csvProblems: found }: Parsed,
	under: Path
): CsvProblems | undefined {
	if (!found) return undefined;
	lines.count(start);
	const { noHeader, ...rest } = found;
	return placedAt(
		noHeader ? { ...rest, noHeaderIn: [{ row: 0, line: 1 }] } : rest,
		under,
		lines.line - 1
	);
}

/** Gives the quotes out of place in a section of names and values, or of a value a line. */
function lineProblems(text: string, section: Bracketed): CsvProblems {
	const names = section.kind === 'record' ? recordNames(section) : undefined;
	return quoteProblems(
		text,
		section.lines.flatMap(({ mark }, i) =>
			mark ? [{ path: [section.key, names ? names[i] : i], mark }] : []
		)
	);
}

/** Lists the unread columns of a table read from its own text, by their paths in the whole document. */
const unreadUnder = (
	{ unread = [] }: Pick<Parsed, 'unread'>,
	under: Path
): UnreadColumn[] => unread.map((u) => ({ ...u, path: [...under, ...u.path] }));

/** Gives the problems of a CSV's tables as its field of Parsed; none, no field. */
function told(
	tables: readonly (CsvProblems | undefined)[]
): Pick<Parsed, 'csvProblems'> {
	const csvProblems = problemsOfAll(tables);
	return csvProblems ? { csvProblems } : {};
}

/**
 * Reads a CSV written in `[Name]` sections (bracketedOf), each under its name: a record of its
 * `name,value` lines, a list of its values, or its table, read as a CSV of its own. Each value reads
 * as a column's would: `151` a number, `11/16/2017` a date.
 */
function readBracketed(
	text: string,
	sections: Bracketed[],
	options: ReadOptions
): Parsed {
	const stated: AuiOptions = {};
	const problems: (CsvProblems | undefined)[] = [];
	const lines = lineCounter(text);
	const { delimiter } = sections[0];
	const single = { ...options, lists: undefined, emptyText: () => true };
	const under = (key: string): Path => [...(options.at ?? []), key];
	const value: Record<string, unknown> = {};
	const tables: TablePart[] = [];
	const unread: UnreadColumn[] = [];
	const state = (read: ReturnType<typeof valueOptionsOf>) => {
		Object.assign(stated, read.options);
		unread.push(...read.unread);
	};
	for (const s of sections) {
		if (s.kind !== 'table') problems.push(lineProblems(text, s));
		if (s.kind === 'table') {
			const read = readDelimited(text.slice(s.start, s.end), {
				...options,
				at: under(s.key)
			});
			const at = pathPattern([s.key]);
			for (const [pattern, fieldOptions] of Object.entries(read.comments ?? {}))
				stated[at + pattern.slice(1)] = fieldOptions;
			tables.push(...rebasedParts(read.tables, [s.key]));
			problems.push(partProblems(lines, s.start, read, [s.key]));
			unread.push(...unreadUnder(read, [s.key]));
			value[s.key] = read.value;
		} else if (s.kind === 'list') {
			const read = typedRows(
				['value'],
				s.lines.map((l) => l.cells),
				delimiter,
				{ ...single, at: under(s.key), pathOf: () => [EACH] }
			);
			value[s.key] = read.rows.map((r) => r.value);
			state(valueOptionsOf(read, (_, index) => [s.key, index ?? EACH]));
		} else {
			const read = typedRows(
				recordNames(s),
				[s.lines.map((l) => l.cells[1] ?? '')],
				delimiter,
				{ ...single, at: under(s.key), pathOf: (name) => [name] }
			);
			value[s.key] = read.rows[0] ?? {};
			state(valueOptionsOf(read, (name) => [s.key, name]));
		}
	}
	return withOptions(
		{
			value,
			csv: delimiter,
			...(tables.length && { tables }),
			...(unread.length && { unread }),
			...told(problems)
		},
		stated
	);
}

/**
 * Reads a CSV of several tables, or one under a title (blocksOf), each table's text as a CSV of its
 * own: `{ tables: { Body: { rows }, Activities: { rows, totals } } }`, or `{ title, rows }` for
 * one. What a table's text states (labels, decimals) moves under the table's path.
 */
function readBlocks(
	text: string,
	blocks: Block[],
	options: ReadOptions
): Parsed {
	const stated: AuiOptions = {};
	const tables: TablePart[] = [];
	const problems: (CsvProblems | undefined)[] = [];
	const unread: UnreadColumn[] = [];
	const lines = lineCounter(text);
	const tableOf = (block: Block, under: Path) => {
		const place = [...(options.at ?? []), ...under];
		const written = text.slice(block.start, block.end);
		// Its rows go under `rows`, unless it reads as more than rows and names them itself.
		let read = readDelimited(written, { ...options, at: [...place, 'rows'] });
		if (!Array.isArray(read.value) && statesWriting(options))
			read = readDelimited(written, { ...options, at: place });
		const rows = Array.isArray(read.value);
		const at = pathPattern(rows ? [...under, 'rows'] : under);
		for (const [pattern, fieldOptions] of Object.entries(read.comments ?? {}))
			stated[at + pattern.slice(1)] = fieldOptions;
		problems.push(
			partProblems(lines, block.start, read, rows ? [...under, 'rows'] : under)
		);
		unread.push(...unreadUnder(read, rows ? [...under, 'rows'] : under));
		const own = rebasedParts(read.tables, under);
		tables.push(
			...(own.length
				? own
				: [
						{
							at: under,
							rows: [...under, 'rows'],
							size: rows ? (read.value as unknown[]).length : 0
						}
					])
		);
		return { value: rows ? { rows: read.value } : read.value, csv: read.csv };
	};
	const lead = blocks[0].lead;
	// One table under a title, nothing before it: its title beside its rows. Else each under `tables`.
	if (blocks.length === 1 && !lead) {
		const [block] = blocks;
		const { value, csv } = tableOf(block, []);
		return withOptions(
			{
				value: { title: block.title, ...(value as object) },
				csv,
				tables,
				...(unread.length && { unread }),
				...told(problems)
			},
			stated
		);
	}
	const read = blocks.map((b) => tableOf(b, ['tables', b.key]));
	return withOptions(
		{
			value: {
				...(lead && { notes: lead.map((l) => l.text) }),
				tables: Object.fromEntries(blocks.map((b, i) => [b.key, read[i].value]))
			},
			csv: read[0].csv,
			tables,
			...(unread.length && { unread }),
			...told(problems)
		},
		stated
	);
}

/** Adds to `r` the keys its text repeats; none adds no field. */
const noting = (r: Parsed, duplicates: DuplicateKey[]): Parsed =>
	duplicates.length ? { ...r, duplicates } : r;

/**
 * Returns the data of an HTTP chunked body (`<hex size>\r\n<data>\r\n`, …, `0\r\n\r\n`), or undefined
 * unless every size matches its chunk exactly. Sizes count UTF-8 bytes.
 */
function dechunk(text: string): string | undefined {
	const first = text.indexOf('\n');
	if (first < 0 || !SIZE.test(text.slice(0, first).trim())) return undefined;
	const bytes = new TextEncoder().encode(text);
	const decoder = new TextDecoder('utf-8', { fatal: true });
	const LF = 10;
	const CR = 13;
	const parts: string[] = [];
	let i = 0;
	while (i < bytes.length) {
		const eol = bytes.indexOf(LF, i);
		if (eol < 0) return undefined;
		const line = new TextDecoder().decode(bytes.subarray(i, eol)).trim();
		if (!SIZE.test(line)) return undefined;
		const size = parseInt(line, 16);
		i = eol + 1;
		if (size === 0) break;
		if (i + size > bytes.length) return undefined;
		try {
			parts.push(decoder.decode(bytes.subarray(i, i + size)));
		} catch {
			return undefined;
		}
		i += size;
		if (bytes[i] === CR) i++;
		if (i < bytes.length && bytes[i] !== LF) return undefined;
		i++;
	}
	return parts.length ? parts.join('') : undefined;
}
