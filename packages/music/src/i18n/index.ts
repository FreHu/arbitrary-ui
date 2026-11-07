import { translateFor } from '@arbitrary-ui/core/i18n/language.svelte';
import cs from './cs.json';
import en from './en.json';
import type { MessageArgs } from './message-args';
import sk from './sk.json';
import uk from './uk.json';

/** Music's words in the UI's language: its own messages (`music.play`), typed by message-args.ts. */
export const t = translateFor<MessageArgs>();

/** A message of music's without arguments, for keys chosen at run time (a picture's name). */
export type PlainKey = {
	[K in keyof MessageArgs]: [MessageArgs[K]] extends [never] ? K : never;
}[keyof MessageArgs];

/** Music's catalogs, which installing it joins to the app's. */
export const messages: Record<string, Record<string, string>> = {
	en,
	cs,
	sk,
	uk
};
