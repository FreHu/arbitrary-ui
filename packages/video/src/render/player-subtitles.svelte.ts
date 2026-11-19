import type { SubtitleTrack } from '../infer/subtitles';
import { attachSubtitles } from './attach-subtitles';

/**
 * Holds a video file's text subtitles in its player (attachSubtitles), with whether one is being read.
 * Create it in a component; a new file needs a new <video>, as a track once added stays on it.
 */
export class PlayerSubtitles {
	/** Holds a track being read; `share` of the file read so far when the whole file is. */
	loading = $state<{ share?: number }>();
	failed = $state(false);

	constructor(
		file: () => Blob | undefined,
		player: () => HTMLVideoElement | undefined,
		label: (track: SubtitleTrack, index: number, all: SubtitleTrack[]) => string
	) {
		$effect(() => {
			const blob = file();
			const v = player();
			if (!blob || !v) return;
			const stop = attachSubtitles(v, blob, label, {
				loading: (share) => (this.loading = { share }),
				idle: () => (this.loading = undefined),
				failed: () => (this.failed = true)
			});
			return () => {
				stop();
				this.loading = undefined;
				this.failed = false;
			};
		});
	}
}
