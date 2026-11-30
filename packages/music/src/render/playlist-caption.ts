import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
import { t } from '../i18n/index';
import { clock } from './audio';

/**
 * Builds a playlist's caption as shown ("3 songs · 4:10"), and its words for a screen reader, which
 * read the length as a length. The length shows only once every song has one.
 */
export function playlistCaption(
	tracks: readonly Record<string, unknown>[],
	locale: string | undefined
): { shown: string; said: string } {
	const count = tracks.length;
	const n = formatCount(count, locale);
	const lengths = tracks.map((r) =>
		typeof r.duration === 'number' ? r.duration : undefined
	);
	if (!lengths.every((l) => l !== undefined)) {
		const text = t('music.songs', { count, n });
		return { shown: text, said: text };
	}
	const total = lengths.reduce((a, b) => a + b, 0);
	return {
		shown: t('music.songsLength', { count, n, length: clock(total, false) }),
		said: t('music.songsLength', {
			count,
			n,
			length: spokenLength(total, false)
		})
	};
}
