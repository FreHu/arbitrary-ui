// Runs the `arbitrary-ui` command: data files as pages, reports, queries, diffs and schemas. HELP lists
// what each command does.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import '@arbitrary-ui/shipped/install-core';
import { exportParts } from '@arbitrary-ui/viewer/export/page';
import { folderOf } from './folder-files';
import { documentReport, formulaTrialOf } from '@arbitrary-ui/viewer/report';
import type { Brand } from '@arbitrary-ui/viewer/types';
import { auiSchema, runtime, version } from 'virtual:cli-assets';
import { addedLines, addFieldsFile, droppedLines } from './add-fields-file';
import { pageSizeWarning, type ExportOptions } from './export-file';
import { exportWithEmbeds } from './embedded-files';
import { COMMENT_PLACES, dataSchemaFile } from './infer-schema';
import { DIFF_FORMATS, diffFiles } from './diff-files';
import { optionsOf } from './options-file';
import { searchFile, selectFile } from './query-file';
import { setValue } from './set-value';
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { isOneOf, messageOf } from '@arbitrary-ui/core/infer/guards';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { pageReport } from './page-file';
import { brandUnderKey, readLicenseKey } from './license';
import { asksHelp, commandHelp, HELP } from './help';
import {
	bytesOf,
	dataInput,
	folderOfInput,
	nameOf,
	PipedData,
	type DataInput,
	type InputFlags
} from './data-input';
import { emit, endWithReader } from './output';
import { completionScript, SHELLS } from './completion';
import { evalRootFormula, formulaValues, noTableText } from './eval-formula';
import { hasEmptyList } from './formula-flags';
import { logItems } from '@arbitrary-ui/core/infer/formats/logs';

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

/** Returns the one data file argument a command takes (or `-` for stdin). */
function oneFileArg(command: string, positionals: string[]) {
	if (positionals.length !== 1)
		throw new Error(
			`${command} takes one data file.\n\n${commandHelp(command)}`
		);
	return positionals[0];
}

/** Resolves the files a command takes on disk alone. */
function onDisk(command: string, files: readonly string[]) {
	if (files.includes('-'))
		throw new Error(
			`${command} doesn't read stdin (-): it takes files on disk.`
		);
	return files.map((f) => resolve(f));
}

/** Runs a command on its data file, or on stdin, and says what the read found of piped data. */
async function withInput(
	command: string,
	arg: string,
	flags: InputFlags,
	run: (input: DataInput) => Promise<void>
) {
	const input = dataInput(command, arg, flags);
	await run(input);
	if (input instanceof PipedData) warn(input.notes);
}

/** Returns the system's language, for what the command says when --lang doesn't. */
const systemLanguage = () => Intl.DateTimeFormat().resolvedOptions().locale;

const OUT_FLAG = { out: { type: 'string', short: 'o' } } as const;
const STDIN_FLAG = { 'stdin-name': { type: 'string' } } as const;

/** Holds the flags of every command that reads a data file with the options beside it. */
const SOURCE_FLAGS = {
	...OUT_FLAG,
	...STDIN_FLAG,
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
	lang: { type: 'string' },
	locale: { type: 'string' },
	tz: { type: 'string' },
	keys: { type: 'string' },
	select: { type: 'string' }
} as const;

const pageOptions = (v: {
	options?: string;
	schema?: string;
	'data-only'?: boolean;
	lang?: string;
	locale?: string;
	tz?: string;
	keys?: string;
	select?: string;
}) => ({
	...readOptions(v),
	language: v.lang ?? systemLanguage(),
	locale: v.locale ?? v.lang,
	timeZone: v.tz,
	keys: oneOf('keys', v.keys, ['labels', 'names']),
	select: v.select
});

const readOptions = (v: {
	options?: string;
	schema?: string;
	'data-only'?: boolean;
	compute?: string[];
}) => ({
	auiText: textArg(v.options, true),
	compute: v.compute,
	schema: schemaArg(v.schema),
	sidecars: !v['data-only']
});

const warn = (warnings: string[]) => {
	for (const w of warnings) console.error(`warning: ${w}`);
};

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
	const raw = oneFileArg('export', positionals);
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
	if (values.open && values.out === '-')
		throw new Error('--open opens a file: -o - writes none.');
	await withInput('export', raw, values, async (input) => {
		const licensed = await brandUnderKey(o.brand, await readLicenseKey());
		if (licensed.warning) warn([licensed.warning]);
		o.brand = licensed.brand;
		o.licensee = licensed.licensee;
		const { doc, warnings } = await exportWithEmbeds(input, o);
		warn(warnings);
		const dir = folderOfInput(input);
		const parts = await exportParts(runtime, doc, {
			readable: values['readable-data'],
			folder: dir === undefined ? undefined : await folderOf(dir)
		});
		const tooBig = pageSizeWarning(
			parts.reduce((n, part) => n + Buffer.byteLength(part), 0)
		);
		if (tooBig) warn([tooBig]);
		const out = emit(
			parts,
			values.out ?? `${fileStem(nameOf(input))}.html`,
			input
		);
		if (values.open && out) open(out);
	});
}

/**
 * Counts what the page counts, as JSON: an agent quotes these numbers, counted by the page's own code
 * over every row, rather than adding up what it read of the file.
 */
async function reportCommand(args: string[]) {
	const { values, positionals } = parse(args, PAGE_FLAGS);
	const raw = oneFileArg('report', positionals);
	await withInput('report', raw, values, async (input) => {
		let beside: Omit<ReturnType<typeof documentReport>, 'tables'> = {
			fields: [],
			moreFields: 0
		};
		const tables = await tablesOf(input, pageOptions(values), (doc) => {
			const { tables, ...rest } = documentReport(
				doc.value,
				doc.auiOptions,
				doc.format,
				doc.schemaOptions,
				doc.path
			);
			beside = rest;
			return tables;
		});
		const { translations, fields, moreFields } = beside;
		emit(
			`${stringify({ file: nameOf(input), tables, ...(translations && { translations }), ...(fields.length && { fields }), ...(moreFields && { moreFields }) }, 2)}\n`,
			values.out,
			input
		);
	});
}

/** Speaks `language` in what the command says from here on. */
async function speak(language: string) {
	await loadLanguage(language);
	useLanguage(language);
}

/** Reads the data file as its page would, and warns of what the read found. */
async function pageDocument(input: DataInput, options: ExportOptions) {
	await speak(options.language);
	const { doc, warnings } = await exportWithEmbeds(input, options);
	warn(warnings);
	return doc;
}

/**
 * Reads the data file as its page would, warns of what the read and each table found, and returns
 * the tables `make` builds from the document: what report and expr print.
 */
async function tablesOf<T extends { path: string; warnings?: string[] }>(
	input: DataInput,
	options: ExportOptions,
	make: (doc: Awaited<ReturnType<typeof exportWithEmbeds>>['doc']) => T[]
): Promise<T[]> {
	const doc = await pageDocument(input, options);
	const tables = make(doc);
	warn(tables.flatMap((t) => (t.warnings ?? []).map((w) => `${t.path}: ${w}`)));
	return tables;
}

/**
 * Tries a formula on the data's tables, as JSON: what it holds, its first values, the items it fails
 * for, and every column it can read with what each holds. With `--values`, prints one table's values, one
 * per item; with `--root`, runs the formula once against the whole document (`@`).
 */
async function exprCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...PAGE_FLAGS,
		root: { type: 'boolean' },
		values: { type: 'boolean' },
		lines: { type: 'boolean' },
		table: { type: 'string' }
	});
	if (positionals.length !== 2)
		throw new Error(
			`expr takes a data file and a formula.\n\n${commandHelp('expr')}`
		);
	if (values.lines && !values.values && !values.root)
		throw new Error('--lines needs --values or --root.');
	if (values.root) {
		const other = (['values', 'compute', 'table'] as const).find(
			(flag) => values[flag] !== undefined
		);
		if (other)
			throw new Error(
				`--root and --${other}: pick one. --root works the formula out once for the whole document, not for a table's items.`
			);
	}
	const [file, formula] = positionals;
	const options: ExportOptions = {
		...pageOptions(values),
		computeAt: { table: values.table }
	};
	await withInput('expr', file, values, async (input) => {
		if (values.root) {
			const doc = await pageDocument(input, options);
			const result = evalRootFormula(formula, doc.value, options.timeZone);
			emit(
				values.lines
					? jsonOut(Array.isArray(result) ? result : [result], true)
					: `${stringify(result, 2)}\n`,
				values.out,
				input
			);
			return;
		}
		const trials = (doc: Awaited<ReturnType<typeof pageDocument>>) => {
			const value = logItems(nameOf(input), doc.value);
			const found = formulaTrialOf(
				formula,
				value,
				doc.auiOptions,
				doc.format,
				doc.schemaOptions,
				doc.path,
				{ table: values.table, every: values.values }
			);
			if (
				!found.length
				&& values.table !== undefined
				&& !hasEmptyList(value, values.table)
			)
				throw new Error(noTableText('expr', values.table, value));
			return { found, value };
		};
		if (values.values) {
			const { found, value } = trials(await pageDocument(input, options));
			const given = formulaValues(found, formula, {
				table: values.table,
				value
			});
			warn(given.warnings);
			emit(jsonOut(given.values, values.lines), values.out, input);
			return;
		}
		const tables = await tablesOf(input, options, (doc) => trials(doc).found);
		emit(
			`${stringify({ file: nameOf(input), formula, tables }, 2)}\n`,
			values.out,
			input
		);
	});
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
	const raw = oneFileArg('page', positionals);
	await withInput('page', raw, {}, (input) => {
		const report = pageReport(
			bytesOf(input).toString('utf8'),
			values.url ?? pathToFileURL(resolve(nameOf(input))).href
		);
		emit(
			`${stringify({ file: nameOf(input), ...report }, 2)}\n`,
			values.out,
			input
		);
		return Promise.resolve();
	});
}

async function inferSchemaCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...OUT_FLAG,
		...STDIN_FLAG,
		comments: { type: 'string' }
	});
	const raw = oneFileArg('infer-schema', positionals);
	const place = oneOf('comments', values.comments, COMMENT_PLACES);
	// The list on stdout beside the schema on stdout would break whatever reads the JSON.
	if (place === 'stdout' && (!values.out || values.out === '-'))
		throw new Error(
			'--comments stdout needs -o <file>: the schema goes to the file, its comments here.'
		);
	await withInput('infer-schema', raw, values, async (input) => {
		const { text, warnings, comments } = await dataSchemaFile(input, place);
		warn(warnings);
		if (emit(text, values.out, input)) for (const c of comments) console.log(c);
	});
}

async function addFieldsCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...READ_FLAGS,
		'drop-hidden': { type: 'boolean' },
		drop: { type: 'string', multiple: true },
		pick: { type: 'string', multiple: true },
		table: { type: 'string', multiple: true }
	});
	const raw = oneFileArg('add-fields', positionals);
	const drop = {
		hidden: values['drop-hidden'],
		drop: values.drop,
		pick: values.pick,
		tables: values.table
	};
	if (drop.tables && !drop.drop && !drop.pick && !values.compute)
		throw new Error('--table needs --drop, --pick or --compute.');
	if (drop.tables && drop.tables.length > 1 && values.compute)
		throw new Error(
			'--compute goes to one table: name one with --table, and add the others’ columns in a second run.'
		);
	const language = systemLanguage();
	await speak(language);
	const o = {
		...readOptions(values),
		computeAt: { table: drop.tables?.[0] },
		language
	};
	await withInput('add-fields', raw, values, async (input) => {
		const { copy, warnings } = await addFieldsFile(
			input,
			o,
			drop.hidden || drop.drop || drop.pick ? drop : undefined
		);
		warn(warnings);
		emit(copy.text, values.out ?? copy.name, input);
		for (const line of addedLines(copy)) console.error(`added ${line}`);
		for (const line of droppedLines(copy)) console.error(`dropped ${line}`);
	});
}

/** Changes the one value a query finds, in the file itself, and says what it held. */
async function setCommand(args: string[]) {
	const { values, positionals } = parse(args, { locale: { type: 'string' } });
	if (positionals.length !== 3)
		throw new Error(
			`set takes a data file, a JSONPath query and the value.\n\n${commandHelp('set')}`
		);
	const [file, query, to] = positionals;
	const [path] = onDisk('set', [file]);
	const set = await setValue(path, query, to, values.locale);
	if (set.unchanged) console.error(`${basename(file)} has that value already.`);
	console.log(stringify({ file: basename(file), ...set }, 2));
}

async function diffCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...OUT_FLAG,
		options: { type: 'string' },
		'data-only': { type: 'boolean' },
		format: { type: 'string' },
		lang: { type: 'string' }
	});
	if (positionals.length < 2)
		throw new Error(`diff takes two data files.\n\n${commandHelp('diff')}`);
	const paths = onDisk('diff', positionals);
	const language = values.lang ?? systemLanguage();
	await speak(language);
	const { text, warnings } = await diffFiles(paths, {
		auiText: textArg(values.options, true),
		format: oneOf('format', values.format, DIFF_FORMATS) ?? 'markdown',
		sidecars: !values['data-only'],
		language
	});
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
			`select takes a data file and a JSONPath query.\n\n${commandHelp('select')}`
		);
	await withInput('select', positionals[0], values, async (input) => {
		const matches = await selectFile(input, positionals[1], {
			...readOptions(values),
			language: 'en'
		});
		emit(
			jsonOut(
				values.values ? matches.map((m) => m.value) : matches,
				values.lines
			),
			values.out,
			input
		);
	});
}

/**
 * Lists the options that apply to a data file, each with the aui file and `files` entry it comes
 * from: an agent checks here which file to edit.
 */
async function optionsCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...SOURCE_FLAGS,
		lang: { type: 'string' }
	});
	const raw = oneFileArg('options', positionals);
	const language = values.lang ?? systemLanguage();
	await speak(language);
	await withInput('options', raw, values, async (input) => {
		const { options, warnings } = await optionsOf(input, {
			...readOptions(values),
			language
		});
		warn(warnings);
		emit(
			`${stringify({ file: nameOf(input), options }, 2)}\n`,
			values.out,
			input
		);
	});
}

/** Finds every key and value matching, as the app's Find matches them, each with where it is. */
async function searchCommand(args: string[]) {
	const { values, positionals } = parse(args, {
		...QUERY_FLAGS,
		regex: { type: 'boolean' },
		words: { type: 'boolean' },
		locale: { type: 'string' },
		tz: { type: 'string' },
		select: { type: 'string' },
		max: { type: 'string' }
	});
	if (positionals.length !== 2)
		throw new Error(
			`search takes a data file and what to look for.\n\n${commandHelp('search')}`
		);
	const [file, text] = positionals;
	if (!text.trim()) throw new Error('search: nothing to look for.');
	const max = values.max === undefined ? 1000 : Number(values.max);
	if (!Number.isInteger(max) || max < 1)
		throw new Error(`--max: ${values.max}? A whole number, 1 or more.`);
	await withInput('search', file, values, async (input) => {
		let result;
		try {
			result = await searchFile(
				input,
				{
					text,
					regex: values.regex,
					words: values.words,
					keys: true
				},
				{
					...readOptions(values),
					language: 'en',
					select: values.select,
					max,
					format: {
						locale: values.locale ?? systemLanguage(),
						timeZone: values.tz
					}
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
			throw new Error(`search: nothing in ${nameOf(input)} matches ${text}.`);
		emit(jsonOut(found, values.lines), values.out, input);
		if (total > found.length)
			console.error(
				`The first ${found.length} of ${total} matches are listed; --max ${total} lists them all.`
			);
	});
}

/** Prints the whole help, or with a command's name after it (`help report`), that command's part. */
const printHelp = async ([command]: string[]) =>
	void process.stdout.write(
		(command === undefined ? undefined : commandHelp(command)) ?? HELP
	);
const printVersion = async () =>
	void process.stdout.write(`arbitrary-ui ${version}\n`);
const printCompletion = async ([shell]: string[]) => {
	if (!shell) throw new Error(`--comp takes a shell: ${SHELLS.join(', ')}.`);
	process.stdout.write(completionScript(shell));
};

const COMMANDS: Record<string, (args: string[]) => Promise<void>> = {
	export: exportCommand,
	report: reportCommand,
	expr: exprCommand,
	page: pageCommand,
	select: selectCommand,
	search: searchCommand,
	options: optionsCommand,
	'add-fields': addFieldsCommand,
	set: setCommand,
	diff: diffCommand,
	schema: async () => void process.stdout.write(auiSchema),
	'infer-schema': inferSchemaCommand,
	help: printHelp,
	'--help': printHelp,
	'-h': printHelp,
	'--version': printVersion,
	'-v': printVersion,
	'--comp': printCompletion
};

async function main(argv: string[]) {
	const [command = 'help', ...rest] = argv;
	if (command.startsWith('--comp='))
		return printCompletion([command.slice('--comp='.length)]);
	const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
	const own = asksHelp(rest) ? commandHelp(command) : undefined;
	if (own) return void process.stdout.write(own);
	if (run) return run(rest);
	throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

endWithReader();
main(process.argv.slice(2)).catch((e: unknown) => {
	console.error(messageOf(e));
	process.exitCode = 1;
});
