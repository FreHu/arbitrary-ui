import { onDestroy } from 'svelte';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import type { RenderSettings } from '@arbitrary-ui/viewer/render/context';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { isBuilt } from '@arbitrary-ui/viewer/render/built-address';
import {
	enclosingWebImages,
	type WebImages
} from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
import { mayLoad } from '@arbitrary-ui/viewer/render/web-media';
import { audioOf, type Sound } from '../infer/sounds';
import { albumId, lyricsIn, player, type Song } from './player.svelte';

type Row = Record<string, unknown>;

const text = (v: unknown) =>
	typeof v === 'string' || typeof v === 'number' ? String(v) : undefined;

/** Returns a song's title: its own, else its file's name. */
export const rowTitle = (row: Row, soundKey: string) =>
	text(row.title)
	?? text(row.name)
	?? String(row[soundKey])
		.split(/[/\\]/)
		.at(-1)!
		.replace(/\.\w+$/, '');
export const rowByline = (row: Row) =>
	[text(row.artist), text(row.album)].filter(Boolean).join(' · ');
export const rowCover = (row: Row) =>
	typeof row.cover === 'string' && row.cover.startsWith('data:image/')
		? row.cover
		: undefined;

/**
 * Holds the songs a page shows (a playlist's rows, a music block's), played by the page's player: they
 * play on when the page that showed them is redrawn or gone. Create it in a component.
 */
export class PageSongs {
	readonly #rows: () => Row[];
	readonly #soundKey: string;
	readonly #s: RenderSettings;
	readonly #images: WebImages | undefined;

	/** Holds each row's sound, and what the player shows of it once this page is gone. */
	sounds = $derived.by((): { sound?: Sound; song: Song }[] =>
		this.#rows().map((row) => {
			const key = this.#soundKey;
			const v = row[key];
			const sound =
				typeof v === 'string' ? audioOf(v, keyWords(key), row) : undefined;
			const song: Song = {
				src: sound?.src ?? String(v),
				title: rowTitle(row, key),
				artist: text(row.artist),
				album: text(row.album),
				cover: rowCover(row),
				lyrics: lyricsIn(row),
				local: !!sound?.local,
				onWeb: !!sound && !sound.inline && !sound.local
			};
			return { sound, song };
		})
	);

	id = $derived(albumId(this.sounds.map((x) => x.song)));
	/** The page's player is on these songs. */
	mine = $derived(player.album?.id === this.id);

	constructor(rows: () => Row[], soundKey: string, s: RenderSettings) {
		this.#rows = rows;
		this.#soundKey = soundKey;
		this.#s = s;
		this.#images = enclosingWebImages();
		// All of them, the ones on other pages too: the player goes on from one to the next by itself.
		this.#images?.hold(() =>
			this.sounds
				.filter(({ song }) => song.onWeb && isBuilt(s, song.src))
				.map(({ song }) => ({ url: song.src, built: true, sound: true }))
		);
		// Without a status bar to stop them from, the songs stop with their page.
		onDestroy(() => {
			if (this.mine && !player.shownIn) player.stop();
		});
	}

	/** Plays song `at`, the player taking the songs from here; the one that didn't start is tried again. */
	play(at: number) {
		if (this.mine && at === player.at && !player.failed) return;
		const s = this.#s;
		inBackground(
			player.start(
				{
					id: this.id,
					songs: this.sounds.map((x) => x.song),
					file: async (src) => s.localFile?.(src),
					mayLoad: (src) => mayLoad(s, src, { images: this.#images })
				},
				at
			)
		);
	}
}
