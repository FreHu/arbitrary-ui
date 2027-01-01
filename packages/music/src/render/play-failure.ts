// Says why a sound didn't play, from what the code knows: the file beside the data, the browser's
// media error, or what play() rejected with.
import { localFileProblem } from '@arbitrary-ui/viewer/render/local-file-note';
import type { RenderSettings } from '@arbitrary-ui/viewer/render/context';
import { t } from '../i18n/index';

/** Names why a sound didn't play. */
export type PlayFailure =
	| { cause: 'missing' }
	| { cause: 'unreadable'; reason: string }
	/** Holds a sound on the web the reader didn't agree to load. */
	| { cause: 'refused' }
	/** Holds the browser not letting it start, as before a click on the page. */
	| { cause: 'blocked' }
	/** Holds a format the browser doesn't decode, or for a link also one that's gone: the browser says the same for both. */
	| { cause: 'unsupported' }
	| { cause: 'damaged' }
	/** Holds reading the sound failing while it played. */
	| { cause: 'lost' };

/**
 * Reads why `el` stopped from its MediaError, else from what play() rejected with: a format the
 * browser can't decode unless it says otherwise.
 */
export function mediaFailure(
	el: HTMLMediaElement,
	rejected?: unknown
): PlayFailure {
	const code = el.error?.code;
	if (code === MediaError.MEDIA_ERR_DECODE) return { cause: 'damaged' };
	if (code === MediaError.MEDIA_ERR_NETWORK) return { cause: 'lost' };
	if (
		code === undefined
		&& rejected instanceof DOMException
		&& rejected.name === 'NotAllowedError'
	)
		return { cause: 'blocked' };
	return { cause: 'unsupported' };
}

/** Says why it didn't play and what to do next: `src` is where it is, `onWeb` whether that's a link. */
export function failureTitle(
	s: Pick<RenderSettings, 'openedAlone'>,
	f: PlayFailure,
	src: string,
	onWeb: boolean
): string {
	switch (f.cause) {
		case 'missing':
			return localFileProblem(s, src);
		case 'unreadable':
			return localFileProblem(s, src, f.reason);
		case 'refused':
			return t('music.refusedTitle');
		case 'blocked':
			return t('music.blockedTitle');
		case 'damaged':
			return t('music.damagedTitle');
		case 'lost':
			return onWeb ? t('music.linkLostTitle') : t('music.fileLostTitle');
		case 'unsupported':
			return onWeb
				? t('music.couldNotPlayTitle', { src })
				: t('music.cantDecodeTitle');
	}
}
