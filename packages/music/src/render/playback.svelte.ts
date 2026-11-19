import { getContext, setContext } from 'svelte';
import type { LyricLine } from '../infer/lrc';

/**
 * Holds what a sound in an object is doing, for its sibling fields: synchronized lyrics follow its
 * time and seek it, and the player ticks its waveform where their lines start and shows the
 * line being sung. Each object provides one (ObjectView); a player and lyrics side by side in
 * it share it.
 */
export class Playback {
	/** Holds the seconds into the sound. */
	time = $state(0);
	playing = $state(false);
	/** Holds its length in seconds, once known. */
	duration = $state(NaN);
	/** Holds the lyrics beside the sound, in time order. */
	lines = $state.raw<LyricLine[]>([]);
	/** Holds the line being sung, the last one started; -1 before the first play. */
	current = $derived.by(() => {
		if (!this.playing && this.time === 0) return -1;
		let at = -1;
		for (const [i, l] of this.lines.entries())
			if (l.time <= this.time) at = i;
			else break;
		return at;
	});

	/** Moves the player, and starts it; unset until a player registers. */
	seek = $state<(seconds: number) => void>();
}

const KEY = Symbol('playback');

export const providePlayback = () => setContext(KEY, new Playback());
export const playbackNearby = (): Playback | undefined => getContext(KEY);

/** Describes a playlist, for the track it shows: the page's player (player.svelte.ts) plays its songs. */
export interface Queue {
	/** The player is on this playlist, so the track shown is the one it plays. */
	readonly playing: boolean;
	/** Hands the playlist to the player, from the track shown. */
	start(): void;
}

const QUEUE = Symbol('queue');
const STAGE = Symbol('stage');

/** Under a playlist, its track's object is where sounds play page-wide (see stageDepth). */
export function provideQueue(queue: Queue, depth: number) {
	setContext(QUEUE, queue);
	setContext(STAGE, depth);
}
export const queueNearby = (): Queue | undefined => getContext(QUEUE);
/** Returns the path length of the object whose sound plays across the page: the document's own, else a playlist's track. */
export const stageDepth = (): number => getContext<number>(STAGE) ?? 0;
