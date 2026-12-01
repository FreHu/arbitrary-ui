import { audioOf, lyricsFile, songFile, webSong } from './infer/sounds';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import { isLrc } from './infer/lrc';
import { musicCore } from './core';
import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { lazy } from '@arbitrary-ui/viewer/render/lazy';
import NowPlaying from './render/NowPlaying.svelte';

// The players, lyrics, piano roll, waveform and playlist load when a document first shows one.
const AudioValue = lazy(() => import('./render/AudioValue.svelte'));
const LyricsValue = lazy(() => import('./render/LyricsValue.svelte'));
const PeaksView = lazy(() => import('./render/PeaksView.svelte'));
const PianoRollView = lazy(() => import('./render/PianoRollView.svelte'));
const PlaylistView = lazy(() => import('./render/PlaylistView.svelte'));
const MusicFence = lazy(() => import('./render/MusicFence.svelte'));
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
