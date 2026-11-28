import { audioOf, lyricsFile, songFile, webSong } from './infer/audio';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import { isLrc } from './infer/lrc';
import { musicCore } from './core';
import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import AudioValue from './render/AudioValue.svelte';
import LyricsValue from './render/LyricsValue.svelte';
import PeaksView from './render/PeaksView.svelte';
import PianoRollView from './render/PianoRollView.svelte';
import PlaylistView from './render/PlaylistView.svelte';
import NowPlaying from './render/NowPlaying.svelte';
import MusicFence from './render/MusicFence.svelte';
import { providePlayback, stageDepth } from './render/playback.svelte';
import IconListMusic from '~icons/lucide/list-music';

/** Adds sounds, lyrics, note names, piano rolls, waveforms and playlists, as a plugin. */
export const music: ViewerPlugin = {
	...musicCore,
	components: {
		audio: AudioValue,
		lyrics: LyricsValue,
		notes: PianoRollView,
		peaks: PeaksView,
		playlist: PlaylistView
	},
	icons: { playlist: IconListMusic },
	statusBar: NowPlaying,
	// Lists songs and lyrics in the opened folder by path, and songs on the web by link; a block of
	// other links stays code.
	fences: {
		music: {
			component: MusicFence,
			draws: (code) =>
				code.split('\n').some((l) => songFile(l) || webSong(l) || lyricsFile(l))
		}
	},
	objectLayout: () => {
		// A sound and its lyrics side by side in an object share where the sound is.
		providePlayback();
		const stageAt = stageDepth();
		return ({ value, path, fields }) => {
			// A sound in the document's top level, or a playlist's track, plays across the page
			// (see AudioValue's `stage`), naming itself: the row is all its own.
			if (path.length !== stageAt) return {};
			const stage = fields.filter(
				(f) =>
					typeof f.value === 'string'
					&& !!audioOf(f.value, keyWords(f.key), value)
			);
			if (!stage.length) return {};
			return {
				wholeRow: new Set(stage.map((f) => f.key)),
				// Its synchronized lyrics beside it.
				aside: fields.find((f) => typeof f.value === 'string' && isLrc(f.value))
					?.key
			};
		};
	}
};
