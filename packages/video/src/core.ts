import type { Plugin } from '@arbitrary-ui/core/plugins';
import type { Formatted } from '@arbitrary-ui/core/infer/values';
import { durationText } from '@arbitrary-ui/core/infer/values/durations';
import { messages } from './i18n/index';
import { isVideo } from './infer/video-format';
import {
	VIDEO_EXTENSIONS,
	VIDEO_READS,
	videoDocument,
	videoPath
} from './infer/video';

/** Describes `kind: 'video'`: a video file in the opened folder, to play; `text` is its path. */
export type VideoFormatted = Formatted & {
	kind: 'video';
	data: { src: string };
};

/** Decides whether an object names a video file: an opened video's document. */
const besideVideo = (parent: unknown) =>
	typeof parent === 'object'
	&& parent !== null
	&& typeof (parent as Record<string, unknown>).video === 'string'
	&& !!videoPath((parent as Record<string, string>).video);

/** Holds video's core half: what a host without the viewer needs. */
export const videoCore = {
	name: 'video',
	messages,
	values: [
		{
			kind: 'video',
			string: (s, c): VideoFormatted | undefined => {
				const src = videoPath(s, c.words, c.parent);
				return src
					? {
							kind: 'video',
							text: src,
							title: src,
							data: { src }
						}
					: undefined;
			}
		},
		{
			kind: 'videoLength',
			// Reads an opened video's `duration`, which its document gives in seconds.
			number: (n, c) =>
				c.words.at(-1) === 'duration' && besideVideo(c.parent)
					? durationText(n * 1000, c.o)
					: undefined
		}
	],
	files: [
		{
			extensions: VIDEO_EXTENSIONS,
			mime: 'video/*',
			sniff: isVideo,
			reads: VIDEO_READS,
			document: videoDocument
		}
	]
} satisfies Plugin;
