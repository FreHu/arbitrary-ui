// `arbitrary-ui export <file>`: the data file as one page that shows it as the app does, for a
// person or an agent at a terminal. `arbitrary-ui add-fields <file>`: a copy of the data with the
// columns its hints add as real fields. `arbitrary-ui schema`: what a hints file may say.
// `arbitrary-ui infer-schema <file>`: a JSON Schema of the data file, inferred from it.
// `arbitrary-ui diff <a> <b>`: the differences between two data files, as Markdown or a JSON Patch.
// `arbitrary-ui report <file>`: what the page counts (rows, totals, groups), as JSON.
// `arbitrary-ui select <file> <jsonpath>`: what the query selects, as JSON.
// `arbitrary-ui search <file> <text>`: every key and value the app's Find would match, as JSON.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import '@arbitrary-ui/shipped/install-core';
import { exportHtml } from '@arbitrary-ui/viewer/export/page';
import { reportOf } from '@arbitrary-ui/viewer/report';
import type { Brand } from '@arbitrary-ui/viewer/types';
import { hintsSchema, runtime } from 'virtual:cli-assets';
import { addedLines, addFieldsFile } from './add-fields-file';
import { exportFile, type ExportOptions } from './export-file';
import { COMMENT_PLACES, dataSchemaFile } from './infer-schema';
import { DIFF_FORMATS, diffFiles } from './diff-files';
import { searchFile, selectFile } from './query-file';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';

const HELP = `Usage:
  arbitrary-ui export <data file> [options]
  arbitrary-ui report <data file> [options]
                                   What the page counts, as JSON: each table's rows, the rows
                                   its hinted filters keep, its totals, its groups and the
                                   chart's measure per group
  arbitrary-ui select <data file> <jsonpath> [options]
                                   What a JSONPath query (RFC 9535) selects, as JSON: each
                                   match's path, line and value
  arbitrary-ui search <data file> <text> [options]
                                   Every key and value matching, as the app's search matches
                                   them, as JSON: each match's path, line and text
  arbitrary-ui add-fields <data file> [options]
                                   A copy of the data with the columns its hints add as real fields
  arbitrary-ui diff <file> <file> [<name>.hints.json] [options]
                                   The differences between two data files, under the
                                   comparison rules of a hints file among them
  arbitrary-ui schema              Print the JSON Schema of a hints file
  arbitrary-ui infer-schema <data file> [-o <file>] [--comments <schema|stdout|none>]
                                   Write a JSON Schema of the data, inferred from it: types,
                                   formats, enums, required fields (default: to stdout)

infer-schema options:
  -o, --out <file>       Write the schema there and print its path (default: to stdout)
  --comments <where>     What each rule rests on: schema, as $comment in it (default);
                         stdout, listed by data path after the path, the schema without
                         them (needs -o); none, left out

diff options:
  --format <markdown|patch>  A list for a ticket, or a JSON Patch (RFC 6902) from the first
                         file to the second (default: markdown)
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --hints <file|-|json>  Hints laid over the hints file among the files
  --lang <tag>           The list's language: en, cs, sk, uk (default: the system's)

report options:
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --hints, --schema, --no-sidecars, --root, --lang, --locale, --tz, --keys, --select
                         As for export: the numbers are the page's export would write

select options:
  --values               Print the values only, without paths and lines
  --lines                One match a line (JSON Lines), for piping
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --hints, --no-sidecars As for export: values the hints mask stay masked

search options:
  --regex                Read <text> as a regular expression, in which case matters
                         (default: every word, case and accents aside)
  --select <jsonpath>    Search only what this query finds (default: the select hint)
  --max <n>              List the first n matches, count the rest (default: 1000)
  --lines, -o, --hints, --no-sidecars    As for select

add-fields options:
  -o, --out <file>       Where to write the copy (default: <name>.with-fields.<ext> here)
  --hints, --schema, --no-sidecars    As for export

Export options:
  -o, --out <file>       Where to write the page (default: <name>.html here)
  --hints <file|-|json>  Hints laid over the ones beside the data; - reads stdin
  --schema <file|-|json> A JSON Schema of the data, in place of the one beside it
  --css <file|->         CSS after the data's own
  --theme <name|file>    colour-blind-safe, paper, nord, outline, terminal, or a .theme.css
  --no-sidecars          Ignore the hints, CSS, labels and schema beside the data
  --root <folder>        Read labels.json from the data's folder up to this one (default: its own folder only)
  --lang <tag>           The page's language: en, cs, sk, uk (default: the system's)
  --locale <tag>         Numbers and dates in this locale (default: --lang, else the reader's)
  --tz <zone>            Times in this zone (default: the reader's)
  --dates <absolute|relative>
  --keys <labels|names>  Headings from the keys' labels or as written
  --mode <light|dark>    Default: the reader's
  --fonts <app|system>   system: the reader's fonts, and the page carries none (smaller)
  --title <text>         Default: the heading hint, else the file's name
  --brand <text>         The line under the page (default: Arbitrary UI, linking to its site)
  --brand-link <url>     Where --brand links: an http or https address (default: no link)
  --no-brand             No line under the page
  --select <jsonpath>    Only what this JSONPath query (RFC 9535) finds: one match, or a list of them
  --readable-data        The data as JSON a text editor can read (default: compressed, about 5x smaller)
  --open                 Open the page in the default browser
`;

/** Text from a file, stdin (`-`), or written in place when it looks like JSON (`{…}`). */
function textArg(value: string | undefined, inline: boolean) {
	if (value === undefined) return undefined;
	if (value === '-') return readFileSync(0, 'utf8');
	if (inline && value.trimStart().startsWith('{')) return value;
	return readFileSync(value, 'utf8');
}

/** A schema as textArg reads it; its `$ref`s resolve from its file's folder, else from here. */
function schemaArg(value: string | undefined) {
	const text = textArg(value, true);
	if (value === undefined || text === undefined) return undefined;
	const inPlace = value === '-' || value.trimStart().startsWith('{');
	return { text, dir: inPlace ? process.cwd() : dirname(resolve(value)) };
}

function oneOf<T extends string>(
	flag: string,
	value: string | undefined,
	allowed: readonly T[]
): T | undefined {
	if (value === undefined || (allowed as readonly string[]).includes(value))
		return value as T | undefined;
	throw new Error(`--${flag}: ${value}? One of ${allowed.join(', ')}.`);
}

/** The page's brand line from --brand, --brand-link and --no-brand; unset, the product's. */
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

/** The flags of every command that reads a data file with what lies beside it. */
const READ_FLAGS = {
	out: { type: 'string', short: 'o' },
	hints: { type: 'string' },
	schema: { type: 'string' },
	'no-sidecars': { type: 'boolean' }
} as const;

/** What READ_FLAGS ask of reading the file. */
const readOptions = (v: {
	hints?: string;
	schema?: string;
	'no-sidecars'?: boolean;
}) => ({
	hints: textArg(v.hints, true),
	schema: schemaArg(v.schema),
	sidecars: !v['no-sidecars']
});

const warn = (warnings: string[]) => {
	for (const w of warnings) console.error(`warning: ${w}`);
};

/** `text` to the file `out` names, saying where it went; without one, to stdout. The path written, if any. */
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
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			...READ_FLAGS,
			css: { type: 'string' },
			theme: { type: 'string' },
			root: { type: 'string' },
			lang: { type: 'string' },
			locale: { type: 'string' },
			tz: { type: 'string' },
			dates: { type: 'string' },
			keys: { type: 'string' },
			mode: { type: 'string' },
			fonts: { type: 'string' },
			title: { type: 'string' },
			select: { type: 'string' },
			brand: { type: 'string' },
			'brand-link': { type: 'string' },
			'no-brand': { type: 'boolean' },
			'readable-data': { type: 'boolean' },
			open: { type: 'boolean' }
		}
	});
	if (positionals.length !== 1)
		throw new Error(`export takes one data file.\n\n${HELP}`);
	const path = resolve(positionals[0]);
	const language =
		values.lang ?? Intl.DateTimeFormat().resolvedOptions().locale;
	const o: ExportOptions = {
		...readOptions(values),
		css: textArg(values.css, false),
		theme: values.theme,
		root: values.root === undefined ? undefined : resolve(values.root),
		language,
		locale: values.locale ?? values.lang,
		timeZone: values.tz,
		dates: oneOf('dates', values.dates, ['absolute', 'relative']),
		keys: oneOf('keys', values.keys, ['labels', 'names']),
		mode: oneOf('mode', values.mode, ['light', 'dark']),
		fonts: oneOf('fonts', values.fonts, ['app', 'system']),
		title: values.title,
		select: values.select,
		brand: brandArg(values.brand, values['brand-link'], values['no-brand'])
	};
	const { doc, warnings } = await exportFile(path, o);
	warn(warnings);
	const out = resolve(
		values.out ?? `${basename(path).replace(/\.[^.]+$/, '')}.html`
	);
	writeFileSync(
		out,
		await exportHtml(runtime, doc, { readable: values['readable-data'] })
	);
	console.log(out);
	if (values.open) open(out);
}

/**
 * What the page counts, as JSON: an agent quotes these numbers, counted by the page's own code
 * over every row, rather than adding up what it read of the file.
 */
async function reportCommand(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			...READ_FLAGS,
			root: { type: 'string' },
			lang: { type: 'string' },
			locale: { type: 'string' },
			tz: { type: 'string' },
			keys: { type: 'string' },
			select: { type: 'string' }
		}
	});
	if (positionals.length !== 1)
		throw new Error(`report takes one data file.\n\n${HELP}`);
	const path = resolve(positionals[0]);
	const language =
		values.lang ?? Intl.DateTimeFormat().resolvedOptions().locale;
	useLanguage(language);
	const { doc, warnings } = await exportFile(path, {
		...readOptions(values),
		root: values.root === undefined ? undefined : resolve(values.root),
		language,
		locale: values.locale ?? values.lang,
		timeZone: values.tz,
		keys: oneOf('keys', values.keys, ['labels', 'names']),
		select: values.select
	});
	warn(warnings);
	const tables = reportOf(
		doc.value,
		doc.hints,
		doc.format,
		doc.schemaHints,
		doc.path
	);
	emit(
		`${JSON.stringify({ file: basename(path), tables }, null, 2)}\n`,
		values.out
	);
}

async function inferSchemaCommand(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			out: { type: 'string', short: 'o' },
			comments: { type: 'string' }
		}
	});
	if (positionals.length !== 1)
		throw new Error(`infer-schema takes one data file.\n\n${HELP}`);
	const place = oneOf('comments', values.comments, COMMENT_PLACES);
	// The list on stdout beside the schema on stdout would break whatever reads the JSON.
	if (place === 'stdout' && !values.out)
		throw new Error(
			'--comments stdout needs -o: the schema goes to the file, its comments here.'
		);
	const { text, warnings, comments } = await dataSchemaFile(
		resolve(positionals[0]),
		place
	);
	warn(warnings);
	if (emit(text, values.out)) for (const c of comments) console.log(c);
}

async function addFieldsCommand(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: READ_FLAGS
	});
	if (positionals.length !== 1)
		throw new Error(`add-fields takes one data file.\n\n${HELP}`);
	const path = resolve(positionals[0]);
	const { copy, warnings } = await addFieldsFile(path, {
		...readOptions(values),
		language: Intl.DateTimeFormat().resolvedOptions().locale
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
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			out: { type: 'string', short: 'o' },
			format: { type: 'string' },
			hints: { type: 'string' },
			lang: { type: 'string' }
		}
	});
	if (positionals.length < 2)
		throw new Error(`diff takes two data files.\n\n${HELP}`);
	useLanguage(values.lang ?? Intl.DateTimeFormat().resolvedOptions().locale);
	const { text, warnings } = await diffFiles(
		positionals.map((p) => resolve(p)),
		{
			hints: textArg(values.hints, true),
			format: oneOf('format', values.format, DIFF_FORMATS) ?? 'markdown'
		}
	);
	warn(warnings);
	emit(text, values.out);
}

/** `items` as one JSON array, or with `lines` as JSON Lines, one item a line. */
const jsonOut = (items: unknown[], lines: boolean | undefined) =>
	lines
		? items.map((i) => `${JSON.stringify(i)}\n`).join('')
		: `${JSON.stringify(items, null, 2)}\n`;

/** The flags of select and search: what they read, and how they print. */
const QUERY_FLAGS = {
	out: { type: 'string', short: 'o' },
	hints: { type: 'string' },
	'no-sidecars': { type: 'boolean' },
	lines: { type: 'boolean' }
} as const;

/** What a JSONPath query selects, as data: an agent's part of a file, without reading all of it. */
async function selectCommand(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: { ...QUERY_FLAGS, values: { type: 'boolean' } }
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

/** Every key and value matching, as the app's Find matches them, each with where it is. */
async function searchCommand(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			...QUERY_FLAGS,
			regex: { type: 'boolean' },
			select: { type: 'string' },
			max: { type: 'string' }
		}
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

async function main(argv: string[]) {
	const [command, ...rest] = argv;
	if (command === 'select') return selectCommand(rest);
	if (command === 'search') return searchCommand(rest);
	if (command === 'export') return exportCommand(rest);
	if (command === 'report') return reportCommand(rest);
	if (command === 'diff') return diffCommand(rest);
	if (command === 'infer-schema') return inferSchemaCommand(rest);
	if (command === 'add-fields') return addFieldsCommand(rest);
	if (command === 'schema') return void process.stdout.write(hintsSchema);
	if (
		!command
		|| command === 'help'
		|| command === '--help'
		|| command === '-h'
	)
		return void process.stdout.write(HELP);
	throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

main(process.argv.slice(2)).catch((e: unknown) => {
	console.error(e instanceof Error ? e.message : String(e));
	process.exitCode = 1;
});
