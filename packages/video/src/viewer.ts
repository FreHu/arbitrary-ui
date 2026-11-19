import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { videoCore } from './core';
import { videoPath } from './infer/video';
import VideoValue from './render/VideoValue.svelte';

/**
 * Shows video files as the video and what their headers say: the document names the file, which plays
 * across the pane above its details, streamed from the file.
 */
export const video: ViewerPlugin = {
	...videoCore,
	components: { video: VideoValue },
	objectLayout:
		() =>
		({ value, path }) =>
			path.length === 0
			&& typeof value.video === 'string'
			&& videoPath(value.video)
				? { wholeRow: new Set(['video']) }
				: {}
};
