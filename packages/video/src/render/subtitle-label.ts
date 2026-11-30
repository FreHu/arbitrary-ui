import { displayName } from '@arbitrary-ui/core/i18n/intl';
import { t } from '../i18n/index';
import type { SubtitleTrack } from '../infer/subtitles';

/** Returns the name the captions menu shows: the track's own, else its language's, else its number. */
const nameOf = (locale: string | undefined, track: SubtitleTrack, i: number) =>
	track.name
	?? (track.language && displayName(locale, 'language', track.language))
	?? track.language
	?? t('video.player.subtitleTrack', { n: i + 1 });

/** Returns a track's name, numbered when another track has the same (two "English", one with sound effects). */
export function subtitleLabel(
	locale: string | undefined,
	track: SubtitleTrack,
	i: number,
	all: SubtitleTrack[]
): string {
	const name = nameOf(locale, track, i);
	const same = all.filter((other, k) => nameOf(locale, other, k) === name);
	return same.length > 1
		? t('video.player.subtitleTrackNumbered', {
				name,
				n: same.indexOf(track) + 1
			})
		: name;
}
