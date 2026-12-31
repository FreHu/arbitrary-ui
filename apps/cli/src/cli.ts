// Runs the `arbitrary-ui` command: data files as pages, reports, queries, diffs and schemas. HELP lists
// what each command does.
import { spawn } from 'node:child_process';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import '@arbitrary-ui/shipped/install-core';
import { exportParts } from '@arbitrary-ui/viewer/export/page';
import { folderOf } from './folder-files';
import {
	documentReport,
	formulaTrialOf,
	tableWarningsOf
} from '@arbitrary-ui/viewer/report';
import type { Brand } from '@arbitrary-ui/viewer/types';
import { auiSchema, chat, runtime, version } from 'virtual:cli-assets';
import { addedLines, addFieldsFile, droppedLines } from './add-fields-file';
import { pageSizeWarning, type ExportOptions } from './export-file';
import { exportWithEmbeds } from './embedded-files';
import {
	dataSchemaFile,
	sharedSchemaFile,
	type DataSchemaFile
} from './infer-schema';
import { applySchemaHint } from './apply-schema';
import { diffFiles } from './diff-files';
import { reportFiles } from './report-files';
import { mcpServer } from './mcp';
import { optionsOf } from './options-file';
import { searchFile, selectFile } from './query-file';
import { setValue } from './set-value';
import { warn } from './say-warnings';
import { webAddress } from '@arbitrary-ui/core/infer/schema/schema-refs';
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
import { completionScript } from './completion';
import {
	CHOICES,
	COMMAND_OPTIONS,
	DIFF_FORMATS,
	SHELLS,
	TAKE_FILES,
	type Command
} from './command-options';
import {
	evalRootFormula,
	formulaValues,
	noTableText,
	zoneText
} from './eval-formula';
import { keysSet } from '@arbitrary-ui/core/infer/column-names';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import { hasEmptyList } from './formula-flags';
import { textIn } from '@arbitrary-ui/core/input/text-in';
import { textArg, writtenInPlace } from './text-input';
import { secondsArg, startTimeLimit } from './time-limit';
import { logItems } from '@arbitrary-ui/core/infer/formats/logs';

/** Reads a schema with textArg; its `$ref`s resolve from its file's folder, else from here. */
function schemaArg(value: string | undefined) {
	if (value !== undefined && webAddress(value))
		throw new Error(
			`--schema: the command makes no network requests. Download ${value}, then give the file.`
		);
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

/**
 * Parses a command's arguments by its options (command-options.ts), and the files and text after them.
 * Starts the time limit of a command that has one.
 */
function parse<C extends Command>(command: C, args: string[]) {
	const parsed = parseArgs({
		args,
		allowPositionals: true,
		options: COMMAND_OPTIONS[command]
	});
	if ('time-limit' in COMMAND_OPTIONS[command]) {
		const given: { 'time-limit'?: string; 'stdin-name'?: string } =
			parsed.values;
		const files = TAKE_FILES.includes(command)
			? parsed.positionals
			: parsed.positionals.slice(0, 1);
		startTimeLimit(
			secondsArg(given['time-limit']),
			files.map((f) => (f === '-' ? (given['stdin-name'] ?? 'stdin') : f))
		);
	}
	return parsed;
}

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
	keys: oneOf('keys', v.keys, CHOICES.keys),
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

async function exportCommand(args: string[]) {
	const { values, positionals } = parse('export', args);
	const raw = oneFileArg('export', positionals);
	const o: ExportOptions = {
		...pageOptions(values),
		css: textArg(values.css, false),
		theme: values.theme,
		dates: oneOf('dates', values.dates, CHOICES.dates),
		colorScheme: colorSchemeArg(values.dark, values.light),
		fonts: oneOf('fonts', values.fonts, CHOICES.fonts) ?? 'system',
		title: values.title,
		brand: brandArg(values.brand, values['brand-link'], values['no-brand']),
		forExport: true
	};
	if (values.open && values.out === '-')
		throw new Error('--open opens a file: -o - writes none.');
	await withInput('export', raw, values, async (input) => {
		const licensed = await brandUnderKey(o.brand, await readLicenseKey());
		if (licensed.warning) warn([licensed.warning]);
		o.brand = licensed.brand;
		o.licensee = licensed.licensee;
		const { doc, hidden, warnings, holds, own } = await exportWithEmbeds(
			input,
			o
		);
		const tableWarnings = tableWarningsOf(
			doc.value,
			doc.auiOptions,
			doc.format,
			doc.schemaOptions,
			doc.path,
			keysSet(own.map(({ text }) => readAui(text ?? '').file))
		);
		const dir = folderOfInput(input);
		const { parts, notes } = await exportParts(runtime, doc, {
			hidden,
			readable: values['readable-data'],
			folder:
				dir === undefined ? undefined : { ...(await folderOf(dir)), holds }
		});
		// Said once there is a page: a file that stops the export is all there is to say.
		warn([...warnings, ...tableWarnings, ...notes]);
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
	const { values, positionals } = parse('report', args);
	if (positionals.length > 1) return reportSeveral(positionals, values);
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
		emit(
			reportText({ file: nameOf(input) }, { tables, ...beside }),
			values.out,
			input
		);
	});
}

/** Writes a report as JSON, under what it is of, leaving out the lists that hold nothing. */
const reportText = (
	of: { file: string } | { files: string[] },
	{
		tables,
		translations,
		fields,
		moreFields
	}: ReturnType<typeof documentReport>
) =>
	`${stringify({ ...of, tables, ...(translations && { translations }), ...(fields.length && { fields }), ...(moreFields && { moreFields }) }, 2)}\n`;

/** Reports on several files compared, such as every language of a project's translations. */
async function reportSeveral(
	positionals: string[],
	values: ReturnType<typeof parse<'report'>>['values']
) {
	const alone = (['schema', 'compute', 'select', 'stdin-name'] as const).find(
		(flag) => values[flag] !== undefined
	);
	if (alone) throw new Error(`--${alone} works on one data file, not several.`);
	const paths = onDisk('report of several files', positionals);
	const o = pageOptions(values);
	await speak(o.language);
	const { files, report, warnings, fileWarnings } = await reportFiles(
		paths,
		o,
		{
			locale: o.locale,
			timeZone: o.timeZone,
			dates: 'absolute',
			keys: o.keys ?? 'labels'
		}
	);
	warn([
		...warnings,
		...report.tables.flatMap((t) =>
			(t.warnings ?? []).map((w) => `${t.path}: ${w}`)
		)
	]);
	const tables = withFileWarnings(report.tables, fileWarnings);
	emit(reportText({ files }, { ...report, tables }), values.out, ...paths);
}

/** Speaks `language` in what the command says from here on. */
async function speak(language: string) {
	await loadLanguage(language);
	useLanguage(language);
}

/** Reads the data file as its page would, and warns of what the read found. */
async function pageDocument(input: DataInput, options: ExportOptions) {
	await speak(options.language);
	const read = await exportWithEmbeds(input, options);
	warn(read.warnings);
	return read;
}

/** Adds what is wrong with the files read to each table's warnings, for whoever reads the JSON alone. */
const withFileWarnings = <T extends { warnings?: string[] }>(
	tables: T[],
	found: readonly string[]
): T[] =>
	found.length
		? tables.map((t) => ({
				...t,
				warnings: [...found, ...(t.warnings ?? [])]
			}))
		: tables;

/**
 * Reads the data file as its page would, warns of what the read and each table found, and returns
 * the tables `make` builds from the document: what report and expr print.
 */
async function tablesOf<T extends { path: string; warnings?: string[] }>(
	input: DataInput,
	options: ExportOptions,
	make: (doc: Awaited<ReturnType<typeof exportWithEmbeds>>['doc']) => T[]
): Promise<T[]> {
	const { doc, fileWarnings } = await pageDocument(input, options);
	const tables = make(doc);
	warn(tables.flatMap((t) => (t.warnings ?? []).map((w) => `${t.path}: ${w}`)));
	return withFileWarnings(tables, fileWarnings);
}

/**
 * Tries a formula on the data's tables, as JSON: what it holds, its first values, the items it fails
 * for, and every column it can read with what each holds. With `--values`, prints one table's values, one
 * per item; with `--root`, runs the formula once against the whole document (`@`).
 */
async function exprCommand(args: string[]) {
	const { values, positionals } = parse('expr', args);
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
			const { doc } = await pageDocument(input, options);
			let zoned = false;
			const result = evalRootFormula(
				formula,
				doc.value,
				options.timeZone,
				() => (zoned = true)
			);
			if (zoned)
				warn([zoneText('expr: the answer takes days', options.timeZone)]);
			emit(
				values.lines
					? jsonOut(Array.isArray(result) ? result : [result], true)
					: `${stringify(result, 2)}\n`,
				values.out,
				input
			);
			return;
		}
		const trials = (doc: Awaited<ReturnType<typeof pageDocument>>['doc']) => {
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
			const { found, value } = trials((await pageDocument(input, options)).doc);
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
	const { values, positionals } = parse('page', args);
	const raw = oneFileArg('page', positionals);
	await withInput('page', raw, {}, (input) => {
		const report = pageReport(
			textIn(bytesOf(input)),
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
	const { values, positionals } = parse('infer-schema', args);
	const place = oneOf('comments', values.comments, CHOICES.comments);
	// The list on stdout beside the schema on stdout would break whatever reads the JSON.
	if (place === 'stdout' && (!values.out || values.out === '-'))
		throw new Error(
			'--comments stdout needs -o <file>: the schema goes to the file, its comments here.'
		);
	const say = (
		{ text, warnings, comments }: DataSchemaFile,
		inputs: readonly DataInput[]
	) => {
		warn(warnings);
		if (emit(text, values.out, ...inputs))
			for (const c of comments) console.log(c);
	};
	if (positionals.length > 1) {
		if (values['stdin-name'] !== undefined)
			throw new Error('--stdin-name works on one data file, not several.');
		const paths = onDisk('infer-schema of several files', positionals);
		const made = await sharedSchemaFile(paths, place);
		say(made, made.data);
		// On stderr: what is on stdout is the schema's path and its comments.
		const hint =
			values.out
			&& values.out !== '-'
			&& made.data.length > 1
			&& applySchemaHint(values.out, made.data);
		if (hint) console.error(hint);
		return;
	}
	const raw = oneFileArg('infer-schema', positionals);
	await withInput('infer-schema', raw, values, async (input) =>
		say(await dataSchemaFile(input, place), [input])
	);
}

async function addFieldsCommand(args: string[]) {
	const { values, positionals } = parse('add-fields', args);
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
		language,
		forExport: true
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
	const { values, positionals } = parse('set', args);
	if (positionals.length !== 3)
		throw new Error(
			`set takes a data file, a JSONPath query and the value.\n\n${commandHelp('set')}`
		);
	const [file, query, to] = positionals;
	const [path] = onDisk('set', [file]);
	const set = await setValue(path, query, to, values.locale);
	if (set.unchanged) console.error(`${basename(file)} has that value already.`);
	if (set.added)
		console.error(
			`${basename(file)} had nothing at ${query}: it was added. Check the spelling if you meant to change a value.`
		);
	const were = set.numberToText ? 'numbers' : set.dateToText && 'dates';
	if (were)
		console.error(
			set.othersToText
				? `With that value at ${query}, the other ${were} of its column read as text. Write it as they are written.`
				: `${query} is text now, where ${basename(file)} had ${were}.`
		);
	console.log(stringify({ file: basename(file), ...set }, 2));
}

async function diffCommand(args: string[]) {
	const { values, positionals } = parse('diff', args);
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
	emit(text, values.out, ...paths);
}

/** Prints `items` as one JSON array, or with `lines` as JSON Lines, one item a line. */
const jsonOut = (items: unknown[], lines: boolean | undefined) =>
	lines
		? items.map((i) => `${stringify(i)}\n`).join('')
		: `${stringify(items, 2)}\n`;

/** Selects what a JSONPath query selects, as data: an agent's part of a file, without reading all of it. */
async function selectCommand(args: string[]) {
	const { values, positionals } = parse('select', args);
	if (positionals.length !== 2)
		throw new Error(
			`select takes a data file and a JSONPath query.\n\n${commandHelp('select')}`
		);
	await withInput('select', positionals[0], values, async (input) => {
		const { matches, warnings } = await selectFile(input, positionals[1], {
			...readOptions(values),
			language: 'en'
		});
		warn(warnings);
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
	const { values, positionals } = parse('options', args);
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
	const { values, positionals } = parse('search', args);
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
		const { found, total, masks, warnings } = result;
		warn(warnings);
		// Said whatever was found: said for some words alone, it would tell that a masked value holds them.
		const maskOnly = 'Only the mask of a masked value is searched.';
		if (!total)
			throw new Error(
				`search: nothing in ${nameOf(input)} matches ${text}.${masks ? ` ${maskOnly}` : ''}`
			);
		if (masks) console.error(maskOnly);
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
async function completionCommand(args: string[]) {
	const { positionals } = parse('completion', args);
	if (positionals.length !== 1)
		throw new Error(`completion takes a shell: ${SHELLS.join(', ')}.`);
	process.stdout.write(completionScript(positionals[0]));
}

/** Serves the chat app that started it, until that closes stdin. */
async function mcpCommand(args: string[]) {
	if (parse('mcp', args).positionals.length)
		throw new Error(
			`mcp takes no file: the agent names it.\n\n${commandHelp('mcp')}`
		);
	serveStdio(() => mcpServer(version, () => chat));
}

const RUN: Record<Command, (args: string[]) => Promise<void>> = {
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
	mcp: mcpCommand,
	schema: async () => void process.stdout.write(auiSchema),
	'infer-schema': inferSchemaCommand,
	completion: completionCommand,
	help: printHelp
};

/** Holds what may stand in place of a command. */
const GLOBAL: Record<string, (args: string[]) => Promise<void>> = {
	'--help': printHelp,
	'-h': printHelp,
	'--version': printVersion,
	'-v': printVersion
};

async function main(argv: string[]) {
	const [command = 'help', ...rest] = argv;
	const commands: typeof GLOBAL = { ...RUN, ...GLOBAL };
	const run = Object.hasOwn(commands, command) ? commands[command] : undefined;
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
