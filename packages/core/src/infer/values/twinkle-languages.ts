// Names the languages twinkle.ts colors, apart from it: syntax.ts reads a language's name before
// twinkleplop, which loads on first use, is there.

/** Lists the languages twinkle.ts colors, by the names syntax.ts resolves them to. */
export const TWINKLE_LANGUAGES = [
	'bash',
	'c',
	'console',
	'cpp',
	'css',
	'csv',
	'diff',
	'docker',
	'dotenv',
	'go',
	'graphql',
	'html',
	'http',
	'ini',
	'js',
	'json',
	'jsonc',
	'md',
	'plain',
	'powershell',
	'py',
	'rs',
	'sql',
	'svelte',
	'toml',
	'ts',
	'tsv',
	'tsx',
	'yaml'
] as const;

export type TwinkleLanguage = (typeof TWINKLE_LANGUAGES)[number];

const NAMES: ReadonlySet<string> = new Set(TWINKLE_LANGUAGES);

/** Tells whether twinkle.ts colors `lang` (a name syntax.ts resolved). */
export const isTwinkleLanguage = (lang: string): lang is TwinkleLanguage =>
	NAMES.has(lang);
