// Runs the quality check over a list of songs, one after another, and what each turned out to be,
// shared with the player of whichever song is open (QualityButton shows it without checking again).
import { getContext, setContext } from 'svelte';
import {
	QualityCheck,
	type QualityFailure,
	type QualityResult
} from './quality-check.svelte';

export type TrackQuality =
	| { phase: 'done'; result: QualityResult }
	| NotChecked;

/** Says why a song has no verdict: it failed, it's too long, or it's a link on the web. */
export type NotChecked =
	| { phase: 'failed'; failure?: QualityFailure }
	| { phase: 'tooLong'; needed: number }
	| { phase: 'link' };

const KEY = Symbol('quality');

export class AlbumCheck {
	/** Holds results by song, in the list's order; undefined until checked. */
	results = $state.raw<(TrackQuality | undefined)[]>([]);
	/** Holds the song being checked, or -1. */
	at = $state(-1);
	readonly check = new QualityCheck();
	#srcs: string[] = [];
	#run = 0;

	/** Checks each song `reads` can read (undefined: one it can't, a link on the web). */
	async run(
		songs: { src: string; read?: () => Promise<ArrayBuffer> }[],
		width: number
	) {
		const run = ++this.#run;
		this.#srcs = songs.map((s) => s.src);
		this.results = [];
		for (let i = 0; i < songs.length; i++) {
			this.at = i;
			const read = songs[i].read;
			let r: TrackQuality = { phase: 'link' };
			if (read) {
				await this.check.run(read, width);
				if (run !== this.#run) return;
				const { phase, result, failure } = this.check;
				if (phase === 'done' && result) r = { phase, result };
				else if (phase === 'tooLong') r = { phase, needed: this.check.needed };
				else r = { phase: 'failed', failure };
			}
			this.results = [...this.results.slice(0, i), r];
		}
		this.at = -1;
	}

	cancel() {
		this.#run++;
		this.check.cancel();
		this.at = -1;
	}

	destroy() {
		this.#run++;
		this.check.destroy();
	}

	/** Returns a song's result, by its sound as written in the data. */
	of(src: string): TrackQuality | undefined {
		// Read first, so a reader asking before the check began hears when it is through.
		const results = this.results;
		const i = this.#srcs.indexOf(src);
		return i < 0 ? undefined : results[i];
	}
}

export const provideAlbumCheck = (c: AlbumCheck) => setContext(KEY, c);
export const albumCheckNearby = (): AlbumCheck | undefined => getContext(KEY);
