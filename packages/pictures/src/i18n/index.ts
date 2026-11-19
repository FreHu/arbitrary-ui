import { pluginWords } from '@arbitrary-ui/core/i18n/language.svelte';
import type { MessageArgs } from './message-args';

/** Provides pictures' words in the UI's language (`pictures.gallery.count`), and its catalogs, which installing it joins to the app's. */
export const { t, messages } = pluginWords<MessageArgs>(
	import.meta.glob('./*.json', { eager: true, import: 'default' })
);
