import { mediaPath } from '@arbitrary-ui/core/infer/values/media';
import { videoFormat, type Track } from './video-format';

/**
 * Lists the video files the plugin opens: the containers Chromium plays. Whether it plays one depends on
 * the codecs inside. A `.webm` of sound alone stays a song's (its sniff).
 */
export const VIDEO_EXTENSIONS = ['.mkv', '.webm', '.mp4', '.m4v', '.mov'];

/** Sets enough of a file's start for a Matroska file's tracks, of its end for an MP4's `moov` box. */
export const VIDEO_READS = { head: 1 << 20, tail: 8 << 20 };

/** Returns a path in the opened folder to a video file, in a field whose name has `words`: an opened video's own unless given. */
export function videoPath(
	s: string,
	words: readonly string[] = ['video'],
	parent?: unknown
): string | undefined {
	const p = mediaPath(s, words, parent);
	const lower = p?.toLowerCase();
	return lower && VIDEO_EXTENSIONS.some((e) => lower.endsWith(e))
		? p
		: undefined;
}

/**
 * Builds an opened video file's document: the file itself, which the viewer plays, then what its
 * headers say. A codec appears once per kind of track; a file with several sound tracks or any
 * subtitles lists them.
 */
export function videoDocument(
	name: string,
	head: Uint8Array,
	end?: { tail: Uint8Array; size: number }
): Record<string, unknown> {
	const f = videoFormat(head, end);
	const doc: Record<string, unknown> = { video: name, format: f.format };
	doc.fileSize = end?.size ?? head.length;
	if (f.duration) doc.duration = f.duration;
	if (f.width && f.height) {
		doc.width = f.width;
		doc.height = f.height;
	}
	if (f.video[0]) doc.videoCodec = f.video[0].codec;
	const [sound] = f.audio;
	if (sound) {
		doc.audioCodec = sound.codec;
		if (sound.channels) doc.channels = sound.channels;
	}
	if (f.audio.length > 1) doc.audioTracks = f.audio.map(described);
	if (f.subtitles.length) doc.subtitles = f.subtitles.map(described);
	return doc;
}

const described = (t: Track) => ({
	...(t.language && { language: t.language }),
	...(t.name && { name: t.name }),
	codec: t.codec,
	...(t.channels && { channels: t.channels })
});

/**
 * Finds the picture codec of an opened video's document that no Chromium decodes (MPEG-2, MPEG-4
 * Part 2 as DivX and Xvid write it, ProRes, Theora): why a video the browser refused failed.
 * Sound is left out: whether Dolby or DTS plays depends on the browser and the computer (some
 * decode it through Windows), which only playing it tells.
 */
export function undecodedPicture(doc: unknown): string | undefined {
	const codec = (doc as Record<string, unknown> | null)?.videoCodec;
	return typeof codec === 'string'
		&& /^(MPEG-2|MPEG-4 Part 2|ProRes|Theora)$/.test(codec)
		? codec
		: undefined;
}
