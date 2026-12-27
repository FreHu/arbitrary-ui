// Lists what is wrong with a data file as it was read, in the words the page shows above the document and
// beside a key. The page's CSV strips and key marks take theirs from here, and so do the command line and
// an exported page.
import { formatCount } from '../i18n/intl';
import { t } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import {
	cellReading,
	pathPattern,
	type AuiOptions,
	type Path
} from '../infer/aui';
import type { DuplicateKey } from '../infer/duplicates';
import type { CsvProblems, QuoteLine } from '../infer/formats/csv';
import type { CutLine } from '../infer/formats/logs';
import type { Token } from '../infer/formats/token';
import { parseResponse } from '../infer/wire';
import { schemaNote, type SchemaLeftOut } from './schema-note';
import { tokenWorth } from './token-note';
import { uncertain, type Decoded } from './decode';

/** Counts the places listed before "…and N more". */
const SHOWN = 5;

/** Holds one thing wrong with a file: what it is, then the first places it is at. */
export interface FileWarning {
	/** Names it for styles and specs: `au-<kind>`. */
	kind:
		| 'stray-quotes'
		| 'unclosed-quote'
		| 'csv-as-cells'
		| 'long-rows'
		| 'other-separators'
		| 'no-header'
		| 'repeated-headers'
		| 'repeated-key'
		| 'cut-lines'
		| 'token'
		| 'guessed-encoding'
		| 'misnamed'
		| 'schema';
	/** Names the file, where the words don't. */
	file?: string;
	intro: string;
	places: { path: Path; text: string }[];
	/** Says how many places go unlisted; unset when every one is listed. */
	more?: string;
}

/** Says how to word warnings. */
export interface WarningWords {
	locale?: string;
	/** Gives the words of another language than the UI's: an exported page's. */
	translate?: Translate;
}

/** Says how many of `all` go unlisted after the first SHOWN. */
function more(
	all: readonly unknown[],
	{ locale, translate = t }: WarningWords
) {
	const rest = all.length - SHOWN;
	return rest > 0
		? translate('document.andMore', {
				count: rest,
				n: formatCount(rest, locale)
			})
		: undefined;
}

/**
 * Lists what a CSV reader should be told of its text. `header` tells what the reader of a page can do
 * about a first line read as data: `advised` to set the option where no button reads it as names and they
 * can set one, `stated` where an option says how to read it, which is no guess to point out.
 */
export function csvWarnings(
	problems: CsvProblems,
	{
		header: { advised = true, stated = false } = {},
		...words
	}: WarningWords & { header?: { advised?: boolean; stated?: boolean } } = {}
): FileWarning[] {
	const { locale, translate = t } = words;
	const count = (n: number) => formatCount(n, locale);
	/** Returns the path of a row of the table: under its field when details come before it. */
	const rowPath = (row: number) =>
		problems.table === undefined ? [row] : [problems.table, row];
	// A line number as shown in the editor beside it: 1502, not 1,502.
	const quoteAt = (q: QuoteLine) => ({
		path: rowPath(q.row),
		text: translate('document.quoteLine', { line: String(q.line) })
	});
	const out: FileWarning[] = [];
	const {
		strayQuotes = [],
		longRows = [],
		otherSeparators = [],
		repeatedHeaders = []
	} = problems;
	if (strayQuotes.length)
		out.push({
			kind: 'stray-quotes',
			intro: translate('document.strayQuotes', {
				count: strayQuotes.length,
				n: count(strayQuotes.length)
			}),
			places: strayQuotes.slice(0, SHOWN).map(quoteAt),
			more: more(strayQuotes, words)
		});
	if (problems.unclosedQuote)
		out.push({
			kind: 'unclosed-quote',
			intro: translate('document.unclosedQuote'),
			places: [quoteAt(problems.unclosedQuote)]
		});
	const { asCells } = problems;
	if (asCells)
		out.push({
			kind: 'csv-as-cells',
			intro:
				asCells.line === undefined
					? translate('document.csvAsCellsNoRows')
					: translate('document.csvAsCells', {
							count: asCells.header,
							n: count(asCells.header)
						}),
			places:
				asCells.row === undefined || asCells.line === undefined
					? []
					: [quoteAt({ row: asCells.row, line: asCells.line })]
		});
	if (longRows.length)
		out.push({
			kind: 'long-rows',
			intro: translate('document.longRows', {
				count: longRows.length,
				n: count(longRows.length)
			}),
			places: longRows.slice(0, SHOWN).map((r) => ({
				path: rowPath(r.row),
				text: translate('document.longRow', {
					line: String(r.line),
					count: r.fields,
					n: count(r.fields)
				})
			})),
			more: more(longRows, words)
		});
	if (otherSeparators.length) {
		const rows = otherSeparators.reduce((n, o) => n + o.rows, 0);
		out.push({
			kind: 'other-separators',
			intro: translate('document.otherSeparators', {
				count: rows,
				n: count(rows)
			}),
			places: otherSeparators.map((o) => ({
				path: rowPath(o.row),
				text: translate('document.otherSeparator', {
					line: String(o.line),
					separator: o.separator
				})
			}))
		});
	}
	if (problems.noHeader && !stated)
		out.push({
			kind: 'no-header',
			intro: advised
				? translate('document.noHeader')
				: translate('document.noHeaderGuessed'),
			places: []
		});
	if (repeatedHeaders.length)
		out.push({
			kind: 'repeated-headers',
			intro: translate('document.repeatedHeaders', {
				count: repeatedHeaders.length,
				n: count(repeatedHeaders.length)
			}),
			places: repeatedHeaders.slice(0, SHOWN).map(quoteAt),
			more: more(repeatedHeaders, words)
		});
	return out;
}

/** Says which records of a JSON-lines file stop partway, by their lines. */
export function cutLineWarnings(
	cut: readonly CutLine[],
	words: WarningWords = {}
): FileWarning[] {
	const { translate = t } = words;
	if (!cut.length) return [];
	return [
		{
			kind: 'cut-lines',
			intro: `${translate('value.cutJsonBadge')}:`,
			places: cut.slice(0, SHOWN).map((c) => ({
				path: [c.row],
				text: translate('document.quoteLine', { line: String(c.line) })
			})),
			more: more(cut, words)
		}
	];
}

/** Says of each key written more than once in one object that only its last value is read. */
export const repeatedKeys = (
	duplicates: readonly DuplicateKey[],
	{ locale, translate = t }: WarningWords = {}
): { path: Path; text: string }[] =>
	duplicates.map((d) => ({
		path: [...d.path, d.key],
		text: translate('document.keyRepeated', {
			count: d.count,
			n: formatCount(d.count, locale)
		})
	}));

/** Holds what reading a file told of it. */
export interface FileRead {
	/** Holds how its bytes were read as text; unset for a file read from its bytes. */
	decoded?: Pick<Decoded, 'by' | 'encoding'>;
	/** Marks a file whose bytes are another kind than its name says. */
	misnamed?: boolean;
	csvProblems?: CsvProblems;
	duplicates?: readonly DuplicateKey[];
	cutLines?: readonly CutLine[];
	/** Says what a JSON Web Token's contents are worth. */
	token?: Token;
	/** Says an option states whether a CSV's first line is its header. */
	headerStated?: boolean;
	/** Says what isn't applied of the schema it goes by. */
	schema?: SchemaLeftOut;
}

/** Gives of a parsed text what it told is wrong with it: every host takes it from here. */
export const toldBy = ({
	csvProblems,
	duplicates,
	cutLines,
	token
}: Pick<FileRead, 'csvProblems' | 'duplicates' | 'cutLines' | 'token'>) => ({
	csvProblems,
	duplicates,
	cutLines,
	token
});

/**
 * Reads what is wrong with the text of a data file read alone, as `name` and its options say its cells
 * read; nothing of one that doesn't read, which is said as that.
 */
export function readAlone(
	name: string,
	text: string,
	auiOptions: AuiOptions
): Pick<
	FileRead,
	'csvProblems' | 'duplicates' | 'cutLines' | 'token' | 'headerStated'
> {
	try {
		const parsed = parseResponse(text, name, cellReading(auiOptions));
		return {
			...toldBy(parsed),
			headerStated: auiOptions.$?.header !== undefined
		};
	} catch {
		return {};
	}
}

/**
 * Lists what is wrong with the file called `name` as `read` found it: none for a file with nothing wrong.
 * `advised` as csvWarnings takes it.
 */
export function fileWarningList(
	name: string,
	{
		decoded,
		misnamed,
		csvProblems,
		duplicates = [],
		cutLines = [],
		token,
		headerStated,
		schema
	}: FileRead,
	{ advised, ...words }: WarningWords & { advised?: boolean } = {}
): FileWarning[] {
	const { translate = t } = words;
	const out: FileWarning[] = [];
	if (misnamed)
		out.push({
			kind: 'misnamed',
			intro: translate('app.misnamed', { names: name }),
			places: []
		});
	if (decoded && uncertain(decoded))
		out.push({
			kind: 'guessed-encoding',
			intro: `${translate(decoded.by === 'chosen' ? 'encoding.chosen' : 'encoding.guessed', { file: name })} ${decoded.encoding}.`,
			places: []
		});
	if (csvProblems)
		out.push(
			...csvWarnings(csvProblems, {
				...words,
				header: { advised, stated: headerStated }
			}).map((w) => ({ ...w, file: name }))
		);
	out.push(
		...cutLineWarnings(cutLines, words).map((w) => ({ ...w, file: name }))
	);
	if (token)
		out.push({
			kind: 'token',
			file: name,
			intro: tokenWorth(token, translate),
			places: []
		});
	if (schema)
		out.push({
			kind: 'schema',
			file: name,
			// The reader of a page has no folder to save it in.
			intro: schemaNote(
				advised === false
					? {
							...schema,
							saveAs: undefined,
							// How the exporter's editor got it is no matter of the page; how old its copy is, is.
							load: schema.load?.state.why === 'old' ? schema.load : undefined
						}
					: schema,
				words
			),
			places: []
		});
	const key = (intro: string): FileWarning => ({
		kind: 'repeated-key',
		file: name,
		intro,
		places: []
	});
	for (const k of repeatedKeys(duplicates.slice(0, SHOWN), words))
		out.push(key(`${pathPattern(k.path)}: ${k.text}`));
	const unlisted = more(duplicates, words);
	if (unlisted) out.push(key(unlisted));
	return out;
}

/** Words a warning as one line, for where there is no page to show it on. */
export const warningLine = ({ file, intro, places, more }: FileWarning) =>
	[file && `${file}:`, intro, places.map((p) => p.text).join(', '), more]
		.filter(Boolean)
		.join(' ');

/** Lists what is wrong with a file (fileWarningList), a line each. */
export const fileWarnings = (
	name: string,
	read: FileRead,
	locale?: string
): string[] => fileWarningList(name, read, { locale }).map(warningLine);
