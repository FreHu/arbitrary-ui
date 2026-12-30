// Lists every command with the options it takes: what the command line is parsed by, and what the shell
// completions offer, so a shell never offers an option the command refuses.
import type { ParseArgsOptionsConfig } from 'node:util';
import { builtInName, builtInThemes } from '@arbitrary-ui/viewer/themes/index';
import { COMMENT_PLACES } from '@arbitrary-ui/core/infer/schema/schema-file';

const OUT = { out: { type: 'string', short: 'o' } } as const;
const STDIN = { 'stdin-name': { type: 'string' } } as const;
/** Holds the option of every command that works on data (time-limit.ts). */
const LIMIT = { 'time-limit': { type: 'string' } } as const;

/** Holds the options of every command that reads a data file with the options beside it. */
const SOURCE = {
	...OUT,
	...LIMIT,
	options: { type: 'string' },
	'data-only': { type: 'boolean' }
} as const;

/** Holds the options of every command that reads a data file with everything beside it. */
const READ = {
	...SOURCE,
	...STDIN,
	schema: { type: 'string' },
	compute: { type: 'string', multiple: true }
} as const;

/** Holds the options of export, report and expr: how the page reads and words its values. */
const PAGE = {
	...READ,
	lang: { type: 'string' },
	locale: { type: 'string' },
	tz: { type: 'string' },
	keys: { type: 'string' },
	select: { type: 'string' }
} as const;

/** Holds the options of select and search: what they read, and how they print. */
const QUERY = { ...SOURCE, ...STDIN, lines: { type: 'boolean' } } as const;

/** Holds each command's options, in the order the help lists the commands. */
export const COMMAND_OPTIONS = {
	export: {
		...PAGE,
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
	},
	report: PAGE,
	expr: {
		...PAGE,
		root: { type: 'boolean' },
		values: { type: 'boolean' },
		lines: { type: 'boolean' },
		table: { type: 'string' }
	},
	page: { ...OUT, ...LIMIT, url: { type: 'string' } },
	select: { ...QUERY, values: { type: 'boolean' } },
	search: {
		...QUERY,
		regex: { type: 'boolean' },
		words: { type: 'boolean' },
		locale: { type: 'string' },
		tz: { type: 'string' },
		select: { type: 'string' },
		max: { type: 'string' }
	},
	options: { ...SOURCE, ...STDIN, lang: { type: 'string' } },
	'add-fields': {
		...READ,
		'drop-hidden': { type: 'boolean' },
		drop: { type: 'string', multiple: true },
		pick: { type: 'string', multiple: true },
		table: { type: 'string', multiple: true }
	},
	set: { ...LIMIT, locale: { type: 'string' } },
	diff: { ...SOURCE, format: { type: 'string' }, lang: { type: 'string' } },
	mcp: {},
	schema: {},
	'infer-schema': {
		...OUT,
		...LIMIT,
		...STDIN,
		comments: { type: 'string' }
	},
	completion: {},
	help: {}
} as const satisfies Record<string, ParseArgsOptionsConfig>;

export type Command = keyof typeof COMMAND_OPTIONS;
export const COMMANDS = Object.keys(COMMAND_OPTIONS) as Command[];

/** Holds the commands whose every argument is a data file; the others' first one is. */
export const TAKE_FILES: readonly Command[] = [
	'report',
	'diff',
	'infer-schema'
];

export const SHELLS = ['bash', 'zsh', 'fish', 'pwsh'] as const;
export const DIFF_FORMATS = ['markdown', 'patch'] as const;

/** Holds the values of each option that takes one of a few. */
export const CHOICES = {
	theme: builtInThemes
		.map(builtInName)
		.filter((name): name is string => name !== undefined),
	dates: ['absolute', 'relative'],
	keys: ['labels', 'names'],
	fonts: ['system', 'app'],
	lang: ['en', 'cs', 'sk', 'uk'],
	comments: COMMENT_PLACES,
	format: DIFF_FORMATS
} as const satisfies Record<string, readonly string[]>;

/** Holds the values of the commands whose argument is one of a few, not a file. */
export const ARGUMENTS: Partial<Record<Command, readonly string[]>> = {
	completion: SHELLS,
	help: COMMANDS.filter((c) => c !== 'help')
};
