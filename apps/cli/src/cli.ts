// Runs the `arbitrary-ui` command: data files as pages, reports, queries, diffs and schemas. HELP lists
// what each command does.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import '@arbitrary-ui/shipped/install-core';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import { formulaTrialOf, reportOf } from '@arbitrary-ui/viewer/report';
import { withFormulaFlags } from './formula-flags';
import type { Brand } from '@arbitrary-ui/viewer/types';
import { auiSchema, runtime, version } from 'virtual:cli-assets';
import { addedLines, addFieldsFile } from './add-fields-file';
import { exportFile, type ExportOptions } from './export-file';
import { COMMENT_PLACES, dataSchemaFile } from './infer-schema';
import { DIFF_FORMATS, diffFiles } from './diff-files';
import { searchFile, selectFile } from './query-file';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, messageOf } from '@arbitrary-ui/core/infer/guards';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { pageReport } from './page-file';

const HELP = `Usage:
  arbitrary-ui export <data file> [options]
  arbitrary-ui report <data file> [options]
                                   What the page counts, as JSON: each table's rows, the rows
                                   the filters its options set keep, its totals, its groups and the
                                   chart's measure per group
  arbitrary-ui expr <data file> <formula> [options]
                                   What a formula gives on each table, as JSON: what it holds,
                                   its first values, the items it fails for, and the columns it
                                   can read with what each holds
  arbitrary-ui page <saved page.html> [options]
                                   What a web page says about itself, as JSON: its title,
                                   meta tags, canonical and hreflang links, its JSON-LD (and
                                   blocks of it that aren't valid JSON), Next.js, Nuxt and SvelteKit data
  arbitrary-ui select <data file> <jsonpath> [options]
                                   What a JSONPath query (RFC 9535) selects, as JSON: each
                                   match's path, line and value
  arbitrary-ui search <data file> <text> [options]
                                   Every key and value matching, as the app's search matches
                                   them, as JSON: each match's path, line and text
  arbitrary-ui add-fields <data file> [options]
                                   A copy of the data with the columns its options add as real fields
  arbitrary-ui diff <file> <file> [<name>.aui.json] [options]
                                   The differences between two data files, under the
                                   comparison rules of their aui files
  arbitrary-ui schema              Print the JSON Schema of an aui file
  arbitrary-ui infer-schema <data file> [-o <file>] [--comments <schema|stdout|none>]
                                   Write a JSON Schema of the data, inferred from it: types,
                                   formats, enums, required fields (default: to stdout)
  arbitrary-ui --version           Print the version

infer-schema options:
  -o, --out <file>       Write the schema there and print its path (default: to stdout)
  --comments <where>     What each rule rests on: schema, as $comment in it (default);
                         stdout, listed by data path after the path, the schema without
                         them (needs -o); none, left out

diff options:
  --format <markdown|patch>  A list for a ticket, or a JSON Patch (RFC 6902) from the first
                         file to the second (default: markdown)
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options <file|-|json>  Options laid over the aui files
  --data-only            Read the data file alone: no aui file, CSS or schema beside it
  --root <folder>        Read aui.json from the files' folders up to this one (default: the
                         folder that holds both)
  --lang <tag>           The list's language: en, cs, sk, uk (default: the system's)

report options:
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --schema, --data-only, --root, --lang, --locale, --tz, --keys, --select,
  --compute              As for export: the numbers are the page's export would write

expr options:
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --schema, --data-only, --root, --lang, --locale, --tz, --keys, --select,
  --compute              As for export: the formula can read the columns those compute

page options:
  --url <address>        The page's address, which its relative links resolve against
                         (default: the file's own)
  -o, --out <file>       Write it there and print its path (default: to stdout)

select options:
  --values               Print the values only, without paths and lines
  --lines                One match a line (JSON Lines), for piping
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --data-only  As for export: values the options mask stay masked

search options:
  --regex                Read <text> as a regular expression, in which case matters
                         (default: every word, case and accents aside)
  --select <jsonpath>    Search only what this query finds (default: the select option)
  --max <n>              List the first n matches, count the rest (default: 1000)
  --lines, -o, --options, --data-only    As for select

add-fields options:
  -o, --out <file>       Where to write the copy (default: <name>.with-fields.<ext> here)
  --options, --schema, --data-only, --compute    As for export

Export options:
  -o, --out <file>       Where to write the page (default: <name>.html here)
  --options <file|-|json>  Options laid over the ones beside the data; - reads stdin
  --schema <file|-|json> A JSON Schema of the data, in place of the one beside it
  --compute <name=formula>  A column worked out by a formula, on the document's table (or the
                         one --select picks); repeat it for more. As the compute option
  --css <file|->         CSS after the data's own
  --theme <name|file>    slate (default), color-blind-safe, paper, nord, raw, terminal, or a .theme.css
  --data-only            Read the data file alone: no aui file, CSS or schema beside it
  --root <folder>        Read aui.json from the data's folder up to this one (default: its own folder only)
  --lang <tag>           The page's language: en, cs, sk, uk (default: the system's)
  --locale <tag>         Numbers and dates in this locale (default: --lang, else the reader's)
  --tz <zone>            Times in this zone (default: the reader's)
  --dates <absolute|relative>
  --keys <labels|names>  Headings from the keys' labels or as written
  --dark, --light        Default: as the reader's device is set
  --fonts <app|system>   system: the reader's fonts, and the page carries none (smaller)
  --title <text>         Default: the heading option, else the file's name
  --brand <text>         The line under the page (default: Arbitrary UI, linking to its site)
  --brand-link <url>     Where --brand links: an http or https address (default: no link)
  --no-brand             No line under the page
  --select <jsonpath>    Only what this JSONPath query (RFC 9535) finds: one match, or a list of them
  --readable-data        The data as JSON a text editor can read (default: compressed, about 5x smaller)
  --open                 Open the page in the default browser

aui is the same command, shorter: aui export orders.json
`;

/** Tells whether an argument is JSON written in place (`{…}`) rather than a file's name. */
const writtenInPlace = (value: string) => value.trimStart().startsWith('{');

/** Reads text from a file, stdin (`-`), or written in place when `inline` allows it. */
function textArg(value: string | undefined, inline: boolean) {
	if (value === undefined) return undefined;
	if (value === '-') return readFileSync(0, 'utf8');
	if (inline && writtenInPlace(value)) return value;
	return readFileSync(value, 'utf8');
}

/** Reads a schema with textArg; its `$ref`s resolve from its file's folder, else from here. */
function schemaArg(value: string | undefined) {
	const text = textArg(value, true);
	if (value === undefined || text === undefined) return undefined;
	const fromFile = value !== '-' && !writtenInPlace(value);
	return { text, dir: fromFile ? dirname(resolve(value)) : process.cwd() };
}

function oneOf<T extends string>(
	flag: string,
	value: string | undefined,
	allowed: readonly T[]
): T | undefined {
	if (value === undefined || isOneOf(allowed, value)) return value;
	throw new Error(`--${flag}: ${value}? One of ${allowed.join(', ')}.`);
}

/** Picks light or dark from --dark and --light; neither follows the reader's device. */
function colorSchemeArg(
	dark: boolean | undefined,
	light: boolean | undefined
): 'light' | 'dark' | undefined {
	if (dark && light) throw new Error('--dark and --light: pick one.');
	if (dark) return 'dark';
	if (light) return 'light';
	return undefined;
}

/** Builds the page's brand line from --brand, --brand-link and --no-brand; unset, the product's. */
function brandArg(
	text: string | undefined,
	link: string | undefined,
	off: boolean | undefined
): Brand | false | undefined {
	if (off) {
		if (text !== undefined || link !== undefined)
			throw new Error('--no-brand: drop --brand and --brand-link.');
		return false;
	}
	if (link !== undefined && text === undefined)
		throw new Error('--brand-link: name the brand with --brand too.');
	if (link !== undefined && !/^https?:\/\//i.test(link))
		throw new Error(`--brand-link: ${link}? An http or https address.`);
	return text === undefined ? undefined : { text, link };
}

/** Opens `path` as the system opens a file of its kind. */
function open(path: string) {
	const opener: Partial<Record<NodeJS.Platform, [string, string[]]>> = {
		win32: ['cmd', ['/c', 'start', '""', `"${path}"`]],
		darwin: ['open', [path]]
	};
	const [cmd, args] = opener[process.platform] ?? ['xdg-open', [path]];
	spawn(cmd, args, {
		detached: true,
		stdio: 'ignore',
		windowsVerbatimArguments: true
	}).unref();
}

/** Parses the command's arguments: its flags, and the files and text after it. */
const parse = <O extends ParseArgsOptionsConfig>(args: string[], options: O) =>
	parseArgs({
		args,
		allowPositionals: true,
		options
	});

/** Resolves the one data file a command takes. */
function oneFile(command: string, positionals: string[]) {
	if (positionals.length !== 1)
		throw new Error(`${command} takes one data file.\n\n${HELP}`);
	return resolve(positionals[0]);
}

/** Returns the system's language, for what the command says when --lang doesn't. */
const systemLanguage = () => Intl.DateTimeFormat().resolvedOptions().locale;

const OUT_FLAG = { out: { type: 'string', short: 'o' } } as const;

/** Holds the flags of every command that reads a data file with the options beside it. */
const SOURCE_FLAGS = {
	...OUT_FLAG,
	options: { type: 'string' },
	'data-only': { type: 'boolean' }
} as const;

/** Holds the flags of every command that reads a data file with everything beside it. */
const READ_FLAGS = {
	...SOURCE_FLAGS,
	schema: { type: 'string' },
	compute: { type: 'string', multiple: true }
} as const;

/** Holds the flags of export and report: how the page reads and words its values. */
const PAGE_FLAGS = {
	...READ_FLAGS,
	root: { type: 'string' },
	lang: { type: 'string' },
	locale: { type: 'string' },
	tz: { type: 'string' },
	keys: { type: 'string' },
	select: { type: 'string' }
} as const;

/** Turns PAGE_FLAGS into what they ask of the page. */
const pageOptions = (v: {
	options?: string;
	schema?: string;
	'data-only'?: boolean;
	root?: string;
	lang?: string;
	locale?: string;
	tz?: string;
	keys?: string;
	select?: string;
}) => ({
	...readOptions(v),
	root: v.root === undefined ? undefined : resolve(v.root),
	language: v.lang ?? systemLanguage(),
	locale: v.locale ?? v.lang,
	timeZone: v.tz,
	keys: oneOf('keys', v.keys, ['labels', 'names']),
	select: v.select
});

/** Turns READ_FLAGS into what they ask of reading the file. */
const readOptions = (v: {
	options?: string;
	schema?: string;
	'data-only'?: boolean;
	compute?: string[];
}) => ({
	auiText: withFormulaFlags(textArg(v.options, true), v.compute),
	schema: schemaArg(v.schema),
	sidecars: !v['data-only']
});

const warn = (warnings: string[]) => {
	for (const w of warnings) console.error(`warning: ${w}`);
};

/** Writes `text` to the file `out` names, saying where it went; without one, to stdout. Returns the path written, if any. */
function emit(text: string, out: string | undefined): string | undefined {
	if (!out) {
		process.stdout.write(text);
		return undefined;
	}
	const path = resolve(out);
	writeFileSync(path, text);
	console.log(path);
	return path;
}

async function exportCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...PAGE_FLAGS,
		css: { type: 'string' },
		theme: { type: 'string' },
		dates: { type: 'string' },
		dark: { type: 'boolean' },
		light: { type: 'boolean' },
		fonts: { type: 'string' },
		title: { type: 'string' },
		brand: { type: 'string' },
		'brand-link': { type: 'string' },
		'no-brand': { type: 'boolean' },
		'readable-data': { type: 'boolean' },
		open: { type: 'boolean' }
	});
	const path = oneFile('export', positionals);
	const o: ExportOptions = {
		...pageOptions(values),
		css: textArg(values.css, false),
		theme: values.theme,
		dates: oneOf('dates', values.dates, ['absolute', 'relative']),
		colorScheme: colorSchemeArg(values.dark, values.light),
		fonts: oneOf('fonts', values.fonts, ['app', 'system']),
		title: values.title,
		brand: brandArg(values.brand, values['brand-link'], values['no-brand'])
	};
	const { doc, warnings } = await exportFile(path, o);
	warn(warnings);
	const out = resolve(values.out ?? `${fileStem(basename(path))}.html`);
	writeFileSync(
		out,
		await exportHtml(runtime, doc, { readable: values['readable-data'] })
	);
	console.log(out);
	if (values.open) open(out);
}

/**
 * Counts what the page counts, as JSON: an agent quotes these numbers, counted by the page's own code
 * over every row, rather than adding up what it read of the file.
 */
async function reportCommand(args: string[]) {
	const { values, positionals } = parse(args, PAGE_FLAGS);
	const path = oneFile('report', positionals);
	const options = pageOptions(values);
	useLanguage(options.language);
	const { doc, warnings } = await exportFile(path, options);
	warn(warnings);
	const tables = reportOf(
		doc.value,
		doc.auiOptions,
		doc.format,
		doc.schemaOptions,
		doc.path
	);
	warn(tables.flatMap((t) => (t.warnings ?? []).map((w) => `${t.path}: ${w}`)));
	emit(`${stringify({ file: basename(path), tables }, 2)}\n`, values.out);
}

/**
 * Tries a formula on the data's tables, as JSON: what it holds, its first values, the items it fails
 * for, and every column it can read with what each holds. An agent iterates on a formula here before
 * writing it into the aui file.
 */
async function exprCommand(args: string[]) {
	const { values, positionals } = parse(args, PAGE_FLAGS);
	if (positionals.length !== 2)
		throw new Error(`expr takes a data file and a formula.\n\n${HELP}`);
	const [file, formula] = positionals;
	const path = resolve(file);
	const options = pageOptions(values);
	useLanguage(options.language);
	const { doc, warnings } = await exportFile(path, options);
	warn(warnings);
	const tables = formulaTrialOf(
		formula,
		doc.value,
		doc.auiOptions,
		doc.format,
		doc.schemaOptions,
		doc.path
	);
	emit(
		`${stringify({ file: basename(path), formula, tables }, 2)}\n`,
		values.out
	);
}

/**
 * Reports what a saved web page says about itself, as JSON: what the browser extension's side panel
 * shows of a live page. Relative addresses in it resolve against --url, else the file's own.
 */
async function pageCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...OUT_FLAG,
		url: { type: 'string' }
	});
	const path = oneFile('page', positionals);
	const report = pageReport(
		readFileSync(path, 'utf8'),
		values.url ?? pathToFileURL(path).href
	);
	emit(`${stringify({ file: basename(path), ...report }, 2)}\n`, values.out);
}

async function inferSchemaCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...OUT_FLAG,
		comments: { type: 'string' }
	});
	const path = oneFile('infer-schema', positionals);
	const place = oneOf('comments', values.comments, COMMENT_PLACES);
	// The list on stdout beside the schema on stdout would break whatever reads the JSON.
	if (place === 'stdout' && !values.out)
		throw new Error(
			'--comments stdout needs -o: the schema goes to the file, its comments here.'
		);
	const { text, warnings, comments } = await dataSchemaFile(path, place);
	warn(warnings);
	if (emit(text, values.out)) for (const c of comments) console.log(c);
}

async function addFieldsCommand(args: string[]) {
	const { values, positionals } = parse(args, READ_FLAGS);
	const path = oneFile('add-fields', positionals);
	const { copy, warnings } = await addFieldsFile(path, {
		...readOptions(values),
		language: systemLanguage()
	});
	warn(warnings);
	const out = resolve(values.out ?? copy.name);
	if (out === path)
		throw new Error(`${basename(path)}: the copy can't overwrite the file.`);
	writeFileSync(out, copy.text);
	for (const line of addedLines(copy)) console.error(`added ${line}`);
	console.log(out);
}

async function diffCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...SOURCE_FLAGS,
		format: { type: 'string' },
		root: { type: 'string' },
		lang: { type: 'string' }
	});
	if (positionals.length < 2)
		throw new Error(`diff takes two data files.\n\n${HELP}`);
	const language = values.lang ?? systemLanguage();
	useLanguage(language);
	const { text, warnings } = await diffFiles(
		positionals.map((p) => resolve(p)),
		{
			auiText: textArg(values.options, true),
			format: oneOf('format', values.format, DIFF_FORMATS) ?? 'markdown',
			sidecars: !values['data-only'],
			root: values.root === undefined ? undefined : resolve(values.root),
			language
		}
	);
	warn(warnings);
	emit(text, values.out);
}

/** Prints `items` as one JSON array, or with `lines` as JSON Lines, one item a line. */
const jsonOut = (items: unknown[], lines: boolean | undefined) =>
	lines
		? items.map((i) => `${stringify(i)}\n`).join('')
		: `${stringify(items, 2)}\n`;

/** Holds the flags of select and search: what they read, and how they print. */
const QUERY_FLAGS = { ...SOURCE_FLAGS, lines: { type: 'boolean' } } as const;

/** Selects what a JSONPath query selects, as data: an agent's part of a file, without reading all of it. */
async function selectCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...QUERY_FLAGS,
		values: { type: 'boolean' }
	});
	if (positionals.length !== 2)
		throw new Error(
			`select takes a data file and a JSONPath query.\n\n${HELP}`
		);
	const matches = await selectFile(resolve(positionals[0]), positionals[1], {
		...readOptions(values),
		language: 'en'
	});
	emit(
		jsonOut(
			values.values ? matches.map((m) => m.value) : matches,
			values.lines
		),
		values.out
	);
}

/** Finds every key and value matching, as the app's Find matches them, each with where it is. */
async function searchCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...QUERY_FLAGS,
		regex: { type: 'boolean' },
		select: { type: 'string' },
		max: { type: 'string' }
	});
	if (positionals.length !== 2)
		throw new Error(
			`search takes a data file and what to look for.\n\n${HELP}`
		);
	const [file, text] = positionals;
	if (!text.trim()) throw new Error('search: nothing to look for.');
	const max = values.max === undefined ? 1000 : Number(values.max);
	if (!Number.isInteger(max) || max < 1)
		throw new Error(`--max: ${values.max}? A whole number, 1 or more.`);
	let result;
	try {
		result = await searchFile(
			resolve(file),
			{
				text,
				regex: values.regex,
				keys: true
			},
			{
				...readOptions(values),
				language: 'en',
				select: values.select,
				max
			}
		);
	} catch (e) {
		if (e instanceof SyntaxError && values.regex)
			throw new Error(
				`--regex: ${text} isn't a regular expression. ${e.message}`,
				{ cause: e }
			);
		throw e;
	}
	const { found, total } = result;
	if (!total)
		throw new Error(`search: nothing in ${basename(file)} matches ${text}.`);
	emit(jsonOut(found, values.lines), values.out);
	if (total > found.length)
		console.error(
			`The first ${found.length} of ${total} matches are listed; --max ${total} lists them all.`
		);
}

const printHelp = async () => void process.stdout.write(HELP);
const printVersion = async () =>
	void process.stdout.write(`arbitrary-ui ${version}\n`);

const COMMANDS: Record<string, (args: string[]) => Promise<void>> = {
	export: exportCommand,
	report: reportCommand,
	expr: exprCommand,
	page: pageCommand,
	select: selectCommand,
	search: searchCommand,
	'add-fields': addFieldsCommand,
	diff: diffCommand,
	schema: async () => void process.stdout.write(auiSchema),
	'infer-schema': inferSchemaCommand,
	help: printHelp,
	'--help': printHelp,
	'-h': printHelp,
	'--version': printVersion,
	'-v': printVersion
};

async function main(argv: string[]) {
	const [command = 'help', ...rest] = argv;
	const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
	if (run) return run(rest);
	throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

main(process.argv.slice(2)).catch((e: unknown) => {
	console.error(messageOf(e));
	process.exitCode = 1;
});
