import { translateFor } from '@arbitrary-ui/core/i18n/language.svelte';
import cs from './cs.json';
import en from './en.json';
import type { MessageArgs } from './message-args';
import sk from './sk.json';
import uk from './uk.json';

/** Math's words in the UI's language: its own messages (`math.unreadable`), typed by message-args.ts. */
export const t = translateFor<MessageArgs>();

/** Math's catalogs, which installing it joins to the app's. */
export const messages: Record<string, Record<string, string>> = {
	en,
	cs,
	sk,
	uk
};
