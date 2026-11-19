import {
	subtitleTracks,
	type Reader,
	type SubtitleTrack
} from '../infer/subtitles';

export interface SubtitleState {
	/** A track is being read; `share` of the file read so far when the whole file is. */
	loading(share?: number): void;
	/** None is being read any more. */
	idle(): void;
	failed(): void;
}

/**
 * Adds a video file's text subtitles to `player` as its own subtitle tracks, listed in its
 * captions menu, each read from the file when the reader picks it (a forced track at once).
 * Returns what stops it; the tracks stay on the player, which can't take one away.
 */
export function attachSubtitles(
	player: HTMLVideoElement,
	file: Blob,
	label: (track: SubtitleTrack, index: number, all: SubtitleTrack[]) => string,
	state: SubtitleState
): () => void {
	let gone = false;
	const read: Reader = async (at, length) =>
		new Uint8Array(await file.slice(at, at + length).arrayBuffer());
	const tracks = new Map<TextTrack, SubtitleTrack>();
	const loaded = new Set<TextTrack>();
	const reading = new Set<TextTrack>();

	const load = (tt: TextTrack, track: SubtitleTrack) => {
		loaded.add(tt);
		reading.add(tt);
		state.loading();
		track
			.cues((share) => {
				if (!gone) state.loading(share);
			})
			.then((cues) => {
				if (gone) return;
				for (const c of cues) tt.addCue(new VTTCue(c.start, c.end, c.text));
			})
			.catch(() => {
				if (gone) return;
				loaded.delete(tt);
				state.failed();
			})
			.finally(() => {
				reading.delete(tt);
				if (!gone && !reading.size) state.idle();
			});
	};
	const sync = () => {
		for (const [tt, track] of tracks)
			if (tt.mode === 'showing' && !loaded.has(tt)) load(tt, track);
	};

	subtitleTracks(read, file.size)
		.then((found) => {
			if (gone) return;
			found.forEach((track, i) => {
				const tt = player.addTextTrack(
					'subtitles',
					label(track, i, found),
					track.language ?? ''
				);
				tt.mode = track.forced ? 'showing' : 'disabled';
				tracks.set(tt, track);
			});
			sync();
		})
		.catch(() => {
			if (!gone) state.failed();
		});
	player.textTracks.addEventListener('change', sync);
	return () => {
		gone = true;
		player.textTracks.removeEventListener('change', sync);
	};
}
