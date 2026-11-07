import { musicCore } from '@arbitrary-ui/core/infer/music';
import type { ViewerPlugin } from '../plugins';
import AudioValue from './AudioValue.svelte';
import LyricsValue from './LyricsValue.svelte';
import PeaksView from './PeaksView.svelte';
import PianoRollView from './PianoRollView.svelte';
import PlaylistView from './PlaylistView.svelte';

/** Sounds, lyrics, note names, piano rolls, waveforms and playlists, as a plugin. */
export const music: ViewerPlugin = {
	...musicCore,
	components: {
		audio: AudioValue,
		lyrics: LyricsValue,
		notes: PianoRollView,
		peaks: PeaksView,
		playlist: PlaylistView
	}
};
