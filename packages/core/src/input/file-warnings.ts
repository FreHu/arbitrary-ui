// Lists what is wrong with a data file as it was read, in the words the page shows above the document and
// beside a key. The page's CSV strips and key marks take theirs from here, and so does the command line.
import { formatCount } from '../i18n/intl';
import { t } from '../i18n/language.svelte';
import { pathPattern, type Path } from '../infer/aui';
import type { DuplicateKey } from '../infer/duplicates';
import type { CsvProblems, QuoteLine } from '../infer/formats/csv';
import { uncertain, type Decoded } from './decode';

/** Counts the places listed before "…and N more". */
const SHOWN = 5;

/** Holds one thing out of place in a CSV's text: what it is, then the first places it is at. */
export interface CsvWarning {
	/** Names it for styles and specs: `au-<kind>`. */
	kind:
		| 'stray-quotes'
		| 'unclosed-quote'
		| 'csv-as-cells'
		| 'long-rows'
		| 'no-header'
		| 'repeated-headers';
	intro: string;
	places: { path: Path; text: string }[];
	/** Says how many places go unlisted; unset when every one is listed. */
	more?: string;
}

/** Says how many of `all` go unlisted after the first SHOWN. */
function more(all: readonly unknown[], locale: string | undefined) {
	const rest = all.length - SHOWN;
	return rest > 0
		? t('document.andMore', { count: rest, n: formatCount(rest, locale) })
		: undefined;
}

/**
 * Lists what a CSV reader should be told of its text. `header` tells what the reader of a page can do
 * about a first line read as data: `offered` where a button reads it as names, `stated` where an option
 * says how to read it, which is no guess to point out.
 */
export function csvWarnings(
	problems: CsvProblems,
	{
		locale,
		header
	}: {
		locale?: string;
		header?: { offered?: boolean; stated?: boolean };
	} = {}
): CsvWarning[] {
	const count = (n: number) => formatCount(n, locale);
	/** Returns the path of a row of the table: under its field when details come before it. */
	const rowPath = (row: number) =>
		problems.table === undefined ? [row] : [problems.table, row];
	// A line number as shown in the editor beside it: 1502, not 1,502.
	const quoteAt = (q: QuoteLine) => ({
		path: rowPath(q.row),
		text: t('document.quoteLine', { line: String(q.line) })
	});
	const out: CsvWarning[] = [];
	const { strayQuotes = [], longRows = [], repeatedHeaders = [] } = problems;
	if (strayQuotes.length)
		out.push({
			kind: 'stray-quotes',
			intro: t('document.strayQuotes', {
				count: strayQuotes.length,
				n: count(strayQuotes.length)
			}),
			places: strayQuotes.slice(0, SHOWN).map(quoteAt),
			more: more(strayQuotes, locale)
		});
	if (problems.unclosedQuote)
		out.push({
			kind: 'unclosed-quote',
			intro: t('document.unclosedQuote'),
			places: [quoteAt(problems.unclosedQuote)]
		});
	const { asCells } = problems;
	if (asCells)
		out.push({
			kind: 'csv-as-cells',
			intro:
				asCells.line === undefined
					? t('document.csvAsCellsNoRows')
					: t('document.csvAsCells', {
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
			intro: t('document.longRows', {
				count: longRows.length,
				n: count(longRows.length)
			}),
			places: longRows.slice(0, SHOWN).map((r) => ({
				path: rowPath(r.row),
				text: t('document.longRow', {
					line: String(r.line),
					count: r.fields,
					n: count(r.fields)
				})
			})),
			more: more(longRows, locale)
		});
	if (problems.noHeader && !header?.stated)
		out.push({
			kind: 'no-header',
			intro: header?.offered
				? t('document.noHeaderGuessed')
				: t('document.noHeader'),
			places: []
		});
	if (repeatedHeaders.length)
		out.push({
			kind: 'repeated-headers',
			intro: t('document.repeatedHeaders', {
				count: repeatedHeaders.length,
				n: count(repeatedHeaders.length)
			}),
			places: repeatedHeaders.slice(0, SHOWN).map(quoteAt),
			more: more(repeatedHeaders, locale)
		});
	return out;
}

/** Says of each key written more than once in one object that only its last value is read. */
export const repeatedKeys = (
	duplicates: readonly DuplicateKey[],
	locale?: string
): { path: Path; text: string }[] =>
	duplicates.map((d) => ({
		path: [...d.path, d.key],
		text: t('document.keyRepeated', {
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
	/** Says an option states whether a CSV's first line is its header. */
	headerStated?: boolean;
}

/**
 * Lists what is wrong with the file called `name` as `read` found it, a line each, for where there is no
 * page to show it on: none for a file with nothing wrong.
 */
export function fileWarnings(
	name: string,
	{ decoded, misnamed, csvProblems, duplicates = [], headerStated }: FileRead,
	locale?: string
): string[] {
	const lines: string[] = [];
	if (misnamed) lines.push(t('app.misnamed', { names: name }));
	if (decoded && uncertain(decoded))
		lines.push(`${t('encoding.guessed', { file: name })} ${decoded.encoding}.`);
	const at = (words: (string | undefined)[]) =>
		`${name}: ${words.filter(Boolean).join(' ')}`;
	for (const w of csvProblems
		? csvWarnings(csvProblems, { locale, header: { stated: headerStated } })
		: [])
		lines.push(at([w.intro, w.places.map((p) => p.text).join(', '), w.more]));
	for (const k of repeatedKeys(duplicates.slice(0, SHOWN), locale))
		lines.push(at([`${pathPattern(k.path)}: ${k.text}`]));
	const unlisted = more(duplicates, locale);
	if (unlisted) lines.push(at([unlisted]));
	return lines;
}
