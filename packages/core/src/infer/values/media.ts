// Recognizes files and media in values: media types, file names beside a stated type, images by link, by
// path or carried in the string.
import { carriedImageOf, imageOf } from '../formats/encoded';
import { formatBytes } from './bytes-and-rates';
import { localPath } from '../guards';
import type { Formatted, FormatOptions } from '../values';
import { t } from '../../i18n/language.svelte';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico)(\?.*)?$/i;

/** Lists the fields beside a file's path that state its media type (`image/jpeg`). */
const MEDIA_TYPE_KEYS = [
	'mimeType',
	'mime_type',
	'contentType',
	'content_type',
	'mime',
	'type'
];
const MEDIA_TYPE = /^[a-z]+\/[a-z0-9][\w.+-]*$/i;
/** Decides whether a string is a media type itself (`image/webp`): a type field's value, never a path to a file. */
export const isMediaType = (s: string) => MEDIA_TYPE.test(s);
/** Decides whether a value is one a stated type speaks for: a file's name, with an extension (`holiday.mp3`), not a media type or a caption (`Kettle`). */
export const asFile = (s: string) =>
	/\.[a-z0-9]{1,5}$/i.test(s) && !isMediaType(s);

/** Finds the media type an object states for the file it names, beside it; `type: "admin"` isn't one. */
export function statedType(parent: unknown): string | undefined {
	if (typeof parent !== 'object' || parent === null) return undefined;
	const p = parent as Record<string, unknown>;
	for (const k of MEDIA_TYPE_KEYS) {
		const v = p[k];
		if (typeof v === 'string' && MEDIA_TYPE.test(v)) return v.toLowerCase();
	}
}

/** Matches `video/mp4; codecs="avc1.64001F"`: a registered top-level type, a subtype, parameters. */
export const MIME_RE =
	/^(application|audio|font|image|message|model|multipart|text|video)\/[\w.+-]{1,100}(\s*;[^\n]{0,500})?$/i;

const IMAGE_KEY = new Set([
	'avatar',
	'image',
	'img',
	'photo',
	'picture',
	'thumbnail',
	'thumb',
	'logo',
	'icon',
	'cover',
	'banner'
]);

/** Decides whether a web address is an image's: by its extension, or a key that names one (`avatar`). */
export const isImageLink = (s: string, words: readonly string[]): boolean =>
	IMAGE_EXT.test(s) || words.some((w) => IMAGE_KEY.has(w));

/** Lists what a field that holds a file is called, beside an image's names. */
const FILE_KEY = new Set([
	'file',
	'filename',
	'name',
	'path',
	'src',
	'audio',
	'sound',
	'voice',
	'recording',
	'song',
	'track',
	'clip',
	'video',
	'movie'
]);

/** Tells whether a field says it holds a file: by its name (`photos`), or a media type stated beside it. */
export const saysFile = (words: readonly string[], parent: unknown) =>
	!!statedType(parent)
	|| words.some((w) => {
		const one = w.replace(/s$/, '');
		return FILE_KEY.has(one) || IMAGE_KEY.has(one);
	});

/**
 * Reads a path to a media file beside the data (localPath), where it is all of the text: not an extension
 * alone (`.mp3`). A sentence or a command can end in a file's name too, so one with a space is a path only
 * in a field that says it holds a file.
 */
export function mediaPath(
	s: string,
	words: readonly string[],
	parent: unknown
): string | undefined {
	const p = localPath(s);
	if (!p || /(?:^|[/\s])\.[^./\s]*$/.test(p)) return undefined;
	return /\s/.test(p) && !saysFile(words, parent) ? undefined : p;
}

/** Formats an image's path beside the data file, read from its folder when the host can. */
export function localImage(
	s: string,
	words: readonly string[],
	parent: unknown
): Formatted | undefined {
	const local = mediaPath(s, words, parent);
	const stated = asFile(s) ? statedType(parent) : undefined;
	// A stated type wins over the name: a misnamed holiday.mp3 that its document says is a JPEG.
	if (local && (stated ? stated.startsWith('image/') : IMAGE_EXT.test(local)))
		return {
			kind: 'image',
			text: local,
			title: local,
			local
		};
	return undefined;
}

/** Formats an image carried in the string itself, captioned "PNG · 126 KB" instead of its base64. */
export function imageFormatted(
	s: string,
	o: FormatOptions
): Formatted | undefined {
	const img = imageOf(s);
	if (!img) {
		const damaged = s.length < 64 ? undefined : carriedImageOf(s);
		return damaged && 'damaged' in damaged
			? {
					kind: 'plain',
					text: t('value.damagedImage', { format: damaged.damaged }),
					title: t('value.damagedImageTitle'),
					tone: 'bad'
				}
			: undefined;
	}
	return {
		kind: 'image',
		text: `${img.format} · ${formatBytes(img.bytes, o.locale)}`,
		href: img.src,
		inline: true
	};
}
