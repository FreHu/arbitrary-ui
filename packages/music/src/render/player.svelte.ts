import { stringify } from '@arbitrary-ui/core/infer/json';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { isLrc, parseLrc } from '../infer/lrc';
import {
	audioContext,
	claimPlayback,
	releasePlayback,
	spectrumTap
} from './audio';
import { Playback } from './playback.svelte';
import { mediaFailure, type PlayFailure } from './play-failure';
import { messageOf } from '@arbitrary-ui/core/infer/guards';

/** Describes a song of an album, as the player needs it once the page that listed it is gone. */
export interface Song {
	/** Holds what the data names: a path beside it, a `data:` or `blob:` URL, a link. */
	src: string;
	title: string;
	artist?: string;
	album?: string;
	/** Holds a `data:image/…` URL. */
	cover?: string;
	/** Holds its synchronized lyrics as LRC, when it has them. */
	lyrics?: string;
	local: boolean;
	onWeb: boolean;
}

/** Describes a playlist handed to the player: its songs, and how to reach their files. */
export interface Album {
	/** The same songs give the same id, so a page showing them again knows they're playing. */
	id: string;
	songs: Song[];
	/** Reads a song beside the data, by its path: a file from disk, read only while it plays. */
	file(src: string): Promise<Blob | undefined>;
	/** Decides whether a song on the web may load: the reader's setting, else they're asked. */
	mayLoad(src: string): Promise<boolean>;
}

const MISSING: PlayFailure = { cause: 'missing' };

/**
 * Tells whether the playlist goes on past a song that failed so: not when the browser held it back
 * or the reader said no, which the next song would meet too.
 */
const skipsPast = (f: PlayFailure) =>
	f.cause !== 'blocked' && f.cause !== 'refused';

/** Reads a song beside the data, or says why it can't: not in the folder, or the host's read error. */
const fileOf = (album: Album, src: string): Promise<Blob | PlayFailure> =>
	album.file(src).then(
		(b) => b ?? MISSING,
		(e: unknown) => ({ cause: 'unreadable', reason: messageOf(e) })
	);

export const albumId = (songs: Song[]) =>
	stringify(songs.map((s) => [s.src, s.title]));

/** Finds a row's synchronized lyrics: its first text that is LRC. */
export const lyricsIn = (row: Record<string, unknown>) =>
	Object.values(row).find(
		(v): v is string => typeof v === 'string' && v.includes('\n') && isLrc(v)
	);

/**
 * Holds the album playing, for the whole page: one <audio>, which the playlist's page and the status
 * bar both drive, so the songs go on while the reader opens other files. Holds the songs' files,
 * not their bytes: only the one playing is read, as the browser streams it.
 */
export class Player {
	album = $state.raw<Album>();
	at = $state(0);
	/** Tracks where the song is and its lyrics: the line being sung, and seeking from a line. */
	readonly playback = new Playback();
	/** Says why the song couldn't be read or played; undefined while nothing went wrong. */
	failure = $state.raw<PlayFailure>();
	get failed() {
		return !!this.failure;
	}
	/** Holds why each song of the album couldn't be read or played, by its place; one that plays later loses its mark. */
	failures = $state.raw<(PlayFailure | undefined)[]>([]);
	/** Counts the status bars showing the player: with none, leaving the playlist stops it. */
	shownIn = $state(0);
	analyser = $state.raw<AnalyserNode>();

	song = $derived(this.album?.songs[this.at]);
	hasNext = $derived(!!this.album && this.at < this.album.songs.length - 1);

	#el: HTMLAudioElement | undefined;
	#url: string | undefined;
	/** Holds the files beside the data, found when the album started: the page that knew the folder may go. */
	#files: (Blob | PlayFailure)[] = [];
	#loading = 0;
	/** Holds the way the reader goes through the songs: on past one that fails, or back past it. */
	#step: 1 | -1 = 1;
	/** Holds the address the element was given for this song: an error from the one before is stale. */
	#src: string | undefined;
	readonly #claim = { stop: () => this.#el?.pause() };

	constructor() {
		this.playback.seek = (s) => this.seek(s);
	}

	/** Returns the one element that plays, made on the first play. */
	get el(): HTMLAudioElement {
		if (this.#el) return this.#el;
		const a = new Audio();
		const p = this.playback;
		a.preload = 'auto';
		a.addEventListener('play', () => (p.playing = !this.failed));
		a.addEventListener('pause', () => (p.playing = false));
		a.addEventListener('timeupdate', () => (p.time = a.currentTime));
		a.addEventListener('loadedmetadata', () => (p.duration = a.duration));
		a.addEventListener('error', () => {
			if (this.#src && a.src === this.#src) this.#fail(mediaFailure(a));
		});
		a.addEventListener('ended', () => {
			p.playing = false;
			if (this.hasNext) inBackground(this.go(this.at + 1));
			else releasePlayback(this.#claim);
		});
		mediaKeys(this);
		return (this.#el = a);
	}

	/** Plays `album` from its song `at`: the songs beside the data found now, read as each plays. */
	async start(album: Album, at: number) {
		if (this.album?.id !== album.id) {
			this.#files = await Promise.all(
				album.songs.map((s) => (s.local ? fileOf(album, s.src) : MISSING))
			);
			this.album = album;
			this.failures = [];
		}
		await this.go(at);
	}

	/**
	 * Moves to song `at` and plays it. One that can't be read or played is marked, and the songs after
	 * it are tried in turn (before it, when `step` is -1) until one plays or none is left.
	 */
	async go(at: number, step: 1 | -1 = 1) {
		const album = this.album;
		const song = album?.songs[at];
		if (!album || !song) return;
		const run = ++this.#loading;
		const el = this.el;
		el.pause();
		this.#revoke();
		this.at = at;
		this.#step = step;
		this.#src = undefined;
		this.failure = undefined;
		// Loading another source drops the pause event still queued: it would stay playing.
		this.playback.playing = false;
		this.playback.time = 0;
		this.playback.duration = NaN;
		this.playback.lines = (song.lyrics && parseLrc(song.lyrics)?.lines) || [];
		let src: string | PlayFailure = song.src;
		if (song.local) {
			const file = this.#files[at];
			src =
				file instanceof Blob ? (this.#url = URL.createObjectURL(file)) : file;
		} else if (song.onWeb && !(await album.mayLoad(song.src)))
			src = { cause: 'refused' };
		if (run !== this.#loading) return;
		if (typeof src !== 'string') {
			el.removeAttribute('src');
			this.#fail(src);
			return;
		}
		el.src = src;
		this.#src = el.src;
		setMetadata(song);
		await this.play();
	}

	async play() {
		if (!this.song || this.failed) return;
		claimPlayback(this.#claim);
		// Heard through the analyser once a picture asked for it: the context must be running.
		if (this.analyser) audioContext();
		const run = this.#loading;
		try {
			await this.el.play();
			if (run === this.#loading && this.failures[this.at])
				this.failures = this.failures.with(this.at, undefined);
		} catch (e) {
			// Paused or moved on before it started is no failure.
			if (
				run === this.#loading
				&& !(e instanceof DOMException && e.name === 'AbortError')
			)
				this.#fail(mediaFailure(this.el, e));
		}
	}

	/**
	 * Marks the song playing as failed, then goes on to the next song the reader's way, or stops there
	 * with the failure shown. The element's error and play()'s rejection count as one failure.
	 */
	#fail(f: PlayFailure) {
		const album = this.album;
		if (this.failure || !album) return;
		this.failure = f;
		// The element said "play" when asked, and says no "pause" after failing.
		this.playback.playing = false;
		const marks = [...this.failures];
		marks[this.at] = f;
		this.failures = marks;
		const next = this.at + this.#step;
		if (skipsPast(f) && next >= 0 && next < album.songs.length)
			inBackground(this.go(next, this.#step));
		else releasePlayback(this.#claim);
	}

	/** Pauses, or plays; a song that didn't start is tried again, so one on the web asks again after a no. */
	toggle() {
		if (this.playback.playing) this.el.pause();
		else if (this.failed) inBackground(this.go(this.at));
		else inBackground(this.play());
	}

	next() {
		if (this.hasNext) inBackground(this.go(this.at + 1));
	}

	/** Goes back to the start of the song, or to the previous song if this one has only just started, as players do. */
	previous() {
		if (this.playback.time > 3 || this.at === 0) this.seek(0);
		else inBackground(this.go(this.at - 1, -1));
	}

	seek(seconds: number) {
		if (!this.#el || !this.song) return;
		this.#el.currentTime = seconds;
		this.playback.time = seconds;
		if (this.#el.paused) inBackground(this.play());
	}

	/** Routes its sound through an analyser, for a picture of it; once, as an element feeds only one. */
	connect(): AnalyserNode | undefined {
		if (this.analyser || this.song?.onWeb) return this.analyser;
		try {
			const ctx = audioContext();
			const a = spectrumTap(ctx);
			ctx.createMediaElementSource(this.el).connect(a).connect(ctx.destination);
			this.analyser = a;
		} catch {
			// Blocked: it plays without a picture.
		}
		return this.analyser;
	}

	/** Stops, and lets go of the album and its files. */
	stop() {
		this.#loading++;
		if (this.#el) {
			this.#el.pause();
			this.#el.removeAttribute('src');
			this.#el.load();
		}
		this.#revoke();
		releasePlayback(this.#claim);
		this.#files = [];
		this.album = undefined;
		this.at = 0;
		this.failure = undefined;
		this.failures = [];
		this.playback.playing = false;
		this.playback.time = 0;
		this.playback.duration = NaN;
		this.playback.lines = [];
		if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
	}

	#revoke() {
		if (this.#url) URL.revokeObjectURL(this.#url);
		this.#url = undefined;
	}
}

/** Wires the keyboard's and the system's media keys. */
function mediaKeys(p: Player) {
	if (!('mediaSession' in navigator)) return;
	const m = navigator.mediaSession;
	m.setActionHandler('play', () => inBackground(p.play()));
	m.setActionHandler('pause', () => p.el.pause());
	m.setActionHandler('nexttrack', () => p.next());
	m.setActionHandler('previoustrack', () => p.previous());
	m.setActionHandler('seekto', (d) => {
		if (d.seekTime !== undefined) p.seek(d.seekTime);
	});
}

/** Sets what the system shows for the song: its media controls, the lock screen. */
function setMetadata(song: Song) {
	if (!('mediaSession' in navigator)) return;
	navigator.mediaSession.metadata = new MediaMetadata({
		title: song.title,
		artist: song.artist ?? '',
		album: song.album ?? '',
		artwork: song.cover ? [{ src: song.cover }] : []
	});
}

/** Holds the page's one player. */
export const player = new Player();
