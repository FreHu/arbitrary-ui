import type { PlainKeyOf } from '@arbitrary-ui/core/i18n/index';
import { pluginWords } from '@arbitrary-ui/core/i18n/language.svelte';
import en from './en.json';
import type { MessageArgs } from './message-args';

/** Provides music's words in the UI's language (`music.play`), and its catalogs, which installing it joins to the app's. */
export const { t, messages } = pluginWords<MessageArgs>(
	en,
	import.meta.glob<Record<string, string>>(['./*.json', '!./en.json'], {
		import: 'default'
	})
);

/** Holds a message of music's without arguments, for keys chosen at run time (a picture's name). */
export type PlainKey = PlainKeyOf<MessageArgs>;
