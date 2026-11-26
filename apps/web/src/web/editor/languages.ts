/** Lists the languages the editor colours. */
export const EDITOR_LANGUAGES = [
	'json',
	'yaml',
	'xml',
	'css',
	'markdown',
	'csv',
	// SQL files, shown as their text.
	'sql'
] as const;

export type EditorLanguage = (typeof EDITOR_LANGUAGES)[number] | 'plaintext';
