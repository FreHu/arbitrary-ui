/** Lists the languages the editor colors. */
export const EDITOR_LANGUAGES = [
	'json',
	'yaml',
	'toml',
	'xml',
	'css',
	'markdown',
	'csv',
	// SQL files, shown as their text.
	'sql'
] as const;

export type EditorLanguage = (typeof EDITOR_LANGUAGES)[number] | 'plaintext';
