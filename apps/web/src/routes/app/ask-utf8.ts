// Asks before a file leaves its encoding, which lacks a character typed into it. Nothing is written while
// the question is open.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { ask } from './ask.svelte';
import type { Unfit } from './file-on-disk.svelte.ts';

/** Writes a character's code point as Unicode does: U+0159. */
const codePoint = (char: string) =>
	`U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

/** Asks whether to save the file as UTF-8; resolves false for going back to the text, and for Escape. */
export const askUtf8 = ({ file, encoding, char }: Unfit): Promise<boolean> =>
	ask({
		title: t('encoding.unfitTitle', { file }),
		body: t('encoding.unfit', { encoding, char, code: codePoint(char) }),
		no: t('encoding.unfitBack'),
		yes: t('encoding.unfitSave')
	});
