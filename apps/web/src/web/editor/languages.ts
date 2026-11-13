/** The languages the editor highlights; the build keeps Monaco's support for these only. */
export const EDITOR_LANGUAGES = ['json', 'yaml', 'xml', 'css'] as const;

export type EditorLanguage = (typeof EDITOR_LANGUAGES)[number] | 'plaintext';
