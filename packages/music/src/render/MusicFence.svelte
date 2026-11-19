<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { lyricsFile, shaderFile, songFile } from '../infer/audio';
	import { parseLrc, type Lyrics } from '../infer/lrc';
	import { t } from '../i18n/index';
	import AudioClip from './AudioClip.svelte';
	import LyricsAlone from './LyricsAlone.svelte';
	import LyricsList from './Lyrics.svelte';
	import { providePlayback } from './playback.svelte';
	import Playlist from './Playlist.svelte';
	import { knownSong, readLyrics, songRow, stem } from './song-files';
	import { PageSongs } from './page-songs.svelte';
	import { provideShader, type ShaderSource } from './shader-nearby';

	/**
	 * Shows a ```music block: the songs it lists by their paths in the opened folder, one as a player in
	 * the text, several as a playlist. A `.lrc` it lists shows in full beside its song, or alone.
	 * Lines that aren't such a path are named as skipped.
	 */
	let { code }: FenceProps = $props();

	const s = settings();
	const lines = $derived(
		code
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean)
	);
	const paths = $derived(lines.filter((l) => songFile(l)));
	const lrcs = $derived(lines.filter((l) => lyricsFile(l)));
	const skipped = $derived(
		lines.filter((l) => !songFile(l) && !lyricsFile(l) && !shaderFile(l))
	);

	/** Finds the visualizer the block names, read as text: the first one it lists. */
	const shaderPath = $derived(lines.find((l) => shaderFile(l)));
	let shader = $state.raw<ShaderSource>();
	// For every sound under the block: its one song, or each track of its playlist.
	provideShader(() => shader);
	$effect(() => {
		const path = shaderPath;
		let gone = false;
		shader = undefined;
		if (!path) return;
		Promise.resolve(s.localFile?.(path))
			.then((file) => file?.text())
			.then((code) => {
				if (!gone && code !== undefined)
					shader = { name: stem(path).split('/').at(-1)!, code };
			})
			.catch(() => {});
		return () => {
			gone = true;
		};
	});

	/** Finds a song's lyrics the block names: by the song's name, or the only ones beside the only song. */
	function namedLyrics(path: string): string | undefined {
		const named = lrcs.find((l) => stem(l) === stem(path));
		if (named) return named;
		return paths.length === 1 && lrcs.length === 1 ? lrcs[0] : undefined;
	}
	/** Holds lyrics the block names for no song of its own, shown on their own. */
	const alone = $derived(
		lrcs.filter((l) => !paths.some((p) => namedLyrics(p) === l))
	);

	let rows = $state.raw<Record<string, unknown>[]>([]);
	$effect(() => {
		const want = paths;
		let gone = false;
		rows = want.map(
			(p) => knownSong(s.localFile, p, namedLyrics(p)) ?? { sound: p }
		);
		Promise.all(want.map((p) => songRow(s.localFile, p, namedLyrics(p))))
			.then((read) => {
				if (!gone) rows = read;
			})
			.catch(() => {});
		return () => {
			gone = true;
		};
	});

	let aloneRead = $state.raw<Lyrics[]>([]);
	$effect(() => {
		const want = alone;
		let gone = false;
		aloneRead = [];
		Promise.all(want.map((p) => readLyrics(s.localFile, p)))
			.then((read) => {
				if (gone) return;
				aloneRead = read.flatMap((text) => {
					const l = text && parseLrc(text);
					return l ? [l] : [];
				});
			})
			.catch(() => {});
		return () => {
			gone = true;
		};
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
	const sound = $derived(paths.length === 1 ? songFile(paths[0]) : undefined);
	const title = $derived(
		text(song?.title)
			?? paths[0]
				?.split('/')
				.at(-1)
				?.replace(/\.\w+$/, '')
	);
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
	const full = $derived(!!paths[0] && !!namedLyrics(paths[0]));

	// The line being sung, under the waveform, whenever the song has lyrics.
	const playback = providePlayback();
	$effect(() => {
		playback.lines = lyrics?.lines ?? [];
	});
</script>

<div class="au-music music">
	{#if skipped.length}
		<p class="skipped">
			{t('music.fence.skipped', {
				lines: formatList(s.format.locale, 'conjunction', skipped)
			})}
		</p>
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
	{#each aloneRead as l, i (i)}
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
		.skipped {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		/* Centres the cover and one column in the text: the player, its picture and the lyrics all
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
