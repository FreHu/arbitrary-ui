/** Lists the languages the editor highlights; the build keeps Monaco's support for these only. */
export const EDITOR_LANGUAGES = [
	'json',
	'yaml',
	'xml',
	'css',
	'markdown',
	// For markdown's ```sql blocks: Monaco colours a fenced block only in a language it has.
	'sql'
] as const;

export type EditorLanguage = (typeof EDITOR_LANGUAGES)[number] | 'plaintext';
