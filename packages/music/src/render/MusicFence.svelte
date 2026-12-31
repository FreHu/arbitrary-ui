<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import { AsyncValue } from '@arbitrary-ui/viewer/render/async-value.svelte.ts';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { loadsUnasked } from '@arbitrary-ui/viewer/render/web-media';
	import { isBuilt } from '@arbitrary-ui/viewer/render/built-address';
	import { enclosingWebImages } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
	import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';
	import { songFile, webSong, webSongTitle } from '../infer/sounds';
	import { fenceLines, namedLyrics, sitesOf, songTitle } from './fence-lines';
	import { parseLrc } from '../infer/lrc';
	import { t } from '../i18n/index';
	import { player } from './player.svelte';
	import AudioClip from './AudioClip.svelte';
	import LyricsAlone from './LyricsAlone.svelte';
	import LyricsList from './Lyrics.svelte';
	import { providePlayback } from './playback.svelte';
	import Playlist from './Playlist.svelte';
	import { knownSong, readLyrics, songRow, stem } from './song-files';
	import { PageSongs } from './page-songs.svelte';
	import { provideShader, type ShaderSource } from './shader-nearby';

	/**
	 * Shows a ```music block: the songs it lists by their paths in the opened folder or their links on
	 * the web, one as a player in the text, several as a playlist. A song on the web loads only once
	 * the reader agrees, and the block says so until then. A `.lrc` it lists shows in full beside its
	 * song, or alone. Other lines are named as skipped.
	 */
	let { code }: FenceProps = $props();

	const s = settings();
	const images = enclosingWebImages();
	const fence = $derived(fenceLines(code));
	const { paths, web, skipped } = $derived(fence);
	/** Lists the songs on the web the reader is asked about first, and their sites. */
	const waiting = $derived(
		web.filter(
			(url) => !loadsUnasked(s, images, { url, built: isBuilt(s, url) })
		)
	);
	const hosts = $derived(sitesOf(waiting));
	const songOf = (line: string) => songFile(line) ?? webSong(line);
	/** Is true while the page's player plays one of them: the reader agreed to load it. */
	const webPlaying = $derived(
		!!player.song?.onWeb && !player.failed && web.includes(player.song.src)
	);
	const webWaits = $derived(
		waiting.length > 0 && !webPlaying && !s.webMedia?.blocked
	);

	/** Finds the visualizer the block names, read as text: the first one it lists. */
	const shaderPath = $derived(fence.shaderPath);
	const shaderRead = new AsyncValue<ShaderSource | undefined>(() => {
		const path = shaderPath;
		if (!path) return undefined;
		return Promise.resolve(s.localFile?.(path))
			.then((file) => file && textOfBlob(file))
			.then((code) =>
				code === undefined
					? undefined
					: { name: stem(path).split('/').at(-1)!, code }
			);
	});
	// For every sound under the block: its one song, or each track of its playlist.
	provideShader(() => shaderRead.current);

	const lyricsOf = (path: string) => namedLyrics(fence, path);
	/** Holds lyrics the block names for no song of its own, shown on their own. */
	const alone = $derived(
		fence.lrcs.filter((l) => !paths.some((p) => lyricsOf(p) === l))
	);

	// A song on the web is named by its link, never read for its tags: nothing loads before the
	// reader agrees, and then it streams. Lyrics the block names are read from the folder.
	const onWeb = (p: string) => ({ sound: p, title: webSongTitle(p) });
	/** Holds each song's row as known before its file is read: its path, or what an earlier drawing read. */
	const rowsKnown: Record<string, unknown>[] = $derived(
		paths.map((p) =>
			webSong(p)
				? onWeb(p)
				: (knownSong(s.localFile, p, lyricsOf(p)) ?? { sound: p })
		)
	);
	const rowsRead = new AsyncValue<Record<string, unknown>[]>(() => {
		const want = paths;
		return Promise.all(
			want.map(async (p) => {
				if (!webSong(p)) return songRow(s.localFile, p, lyricsOf(p));
				const lrc = lyricsOf(p);
				const lyrics = lrc && (await readLyrics(s.localFile, lrc));
				return lyrics ? { ...onWeb(p), lyrics } : onWeb(p);
			})
		);
	});
	const rows = $derived(rowsRead.current ?? rowsKnown);

	const aloneRead = new AsyncValue(() => {
		const want = alone;
		return Promise.all(want.map((p) => readLyrics(s.localFile, p))).then(
			(read) =>
				read.flatMap((text) => {
					const l = text && parseLrc(text);
					return l ? [l] : [];
				})
		);
	});

	const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
	const song = $derived(rows.length === 1 ? rows[0] : undefined);
	/** The one song plays on the page's player, so it plays on as the markdown is edited and drawn again. */
	const page = new PageSongs(() => (song ? [song] : []), 'sound', s);
	const queue = {
		get playing() {
			return page.mine;
		},
		start: () => page.play(0)
	};
	const sound = $derived(paths.length === 1 ? songOf(paths[0]) : undefined);
	const title = $derived(songTitle(text(song?.title), paths[0]));
	const byline = $derived(
		[text(song?.artist), text(song?.album)].filter(Boolean).join(' · ')
	);
	const cover = $derived(
		text(song?.cover)?.startsWith('data:image/') ? text(song?.cover) : undefined
	);

	const lyrics = $derived.by(() => {
		const lrc = text(song?.lyrics);
		return lrc ? parseLrc(lrc) : undefined;
	});
	/** The block names the song's lyrics: all their lines show, not only the one being sung. */
	const full = $derived(!!paths[0] && !!lyricsOf(paths[0]));

	// The line being sung, under the waveform, whenever the song has lyrics.
	const playback = providePlayback();
	$effect(() => {
		playback.lines = lyrics?.lines ?? [];
	});
</script>

<div class="au-music music">
	{#if skipped.length}
		<p class="skipped small-note">
			{t('music.fence.skipped', {
				lines: formatList(s.format.locale, 'conjunction', skipped)
			})}
		</p>
	{/if}
	{#if webWaits}
		<div
			class="au-web-songs ask-note"
			role="note"
		>
			<p>
				{appT('webMedia.privacy')}
				{t('music.fence.webWaits', {
					hosts: formatList(s.format.locale, 'conjunction', hosts),
					count: waiting.length
				})}
			</p>
		</div>
	{/if}
	{#if sound && song}
		<div class="song">
			{#if cover}
				<img
					class="cover"
					src={cover}
					alt=""
				/>
			{/if}
			<div class="player">
				<p class="names">
					<span class="title">{title}</span>
					{#if byline}<span class="byline">{byline}</span>{/if}
				</p>
				{#key sound.src}
					<AudioClip
						{sound}
						caption={sound.src}
						named
						{queue}
						heading={[title, text(song.artist)].filter(Boolean).join(' · ')}
					/>
				{/key}
				{#if full && lyrics}
					<LyricsList {lyrics} />
				{/if}
			</div>
		</div>
	{:else if rows.length > 1}
		<Playlist
			tracks={rows}
			soundKey="sound"
		/>
	{/if}
	{#each aloneRead.current ?? [] as l, i (i)}
		<LyricsAlone lyrics={l} />
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.music {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			margin-block: 0.5rem;
		}
		/* Centers the cover and one column in the text: the player, its picture and the lyrics all
		   as wide as it, so they line up. Shrunk to fit instead, the picture would shrink too. */
		.song {
			display: flex;
			justify-content: center;
			align-items: flex-start;
			gap: 0.75rem;
		}
		.cover {
			flex-shrink: 0;
			width: 4rem;
			height: 4rem;
			border-radius: var(--radius-md);
			object-fit: cover;
		}
		.player {
			display: flex;
			flex: 0 1 40rem;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
		}
		.player > :global(.au-audio),
		.player > :global(.au-lyrics) {
			width: 100%;
		}
		.names {
			display: flex;
			flex-wrap: wrap;
			gap: 0 0.5rem;
			align-items: baseline;
		}
		.title {
			font-weight: 600;
			color: var(--color-ink);
		}
		.byline {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
	}
</style>
