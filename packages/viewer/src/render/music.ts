import { musicCore } from '@arbitrary-ui/core/infer/music';
import type { ViewerPlugin } from '../plugins';
import AudioValue from './AudioValue.svelte';
import LyricsValue from './LyricsValue.svelte';

/** Sounds, lyrics and note names, as a plugin. */
export const music: ViewerPlugin = {
	...musicCore,
	components: { audio: AudioValue, lyrics: LyricsValue }
};
