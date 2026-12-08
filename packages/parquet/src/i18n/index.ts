import { pluginWords } from '@arbitrary-ui/core/i18n/language.svelte';
import en from './en.json';
import type { MessageArgs } from './message-args';

/** Provides Parquet's words in the UI's language (`parquet.damaged`), and its catalogs, which installing it joins to the app's. */
export const { t, messages } = pluginWords<MessageArgs>(
	en,
	import.meta.glob<Record<string, string>>(['./*.json', '!./en.json'], {
		import: 'default'
	})
);
