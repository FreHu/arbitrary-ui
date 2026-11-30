import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Where a made schema went: beside the data, where the page reads it; the downloads; the Schema tab alone. */
export type SchemaWent = 'beside' | 'downloads' | 'tab';

/** Says where the schema `name` went; nothing for the Schema tab, which the reader watched it fill. */
export function schemaWentText(
	went: SchemaWent,
	name: string
): string | undefined {
	if (went === 'beside') return t('app.schemaWritten', { name });
	if (went === 'downloads') return t('app.schemaDownloaded', { name });
	return undefined;
}
