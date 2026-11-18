<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import {
		spokenLength,
		t as appT
	} from '@arbitrary-ui/core/i18n/language.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import { t } from '../i18n/index';
	import IconAudioLines from '~icons/lucide/audio-lines';
	import { clock } from './audio';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import ClockTime from './ClockTime.svelte';
	import ObjectView from '@arbitrary-ui/viewer/render/ObjectView.svelte';
	import { provideQueue } from './playback.svelte';
	import { albumId, lyricsIn, player, type Song } from './player.svelte';
	import { mayLoad } from '@arbitrary-ui/viewer/render/web-media';
	import { onDestroy, untrack } from 'svelte';
	import { keyWords } from '@arbitrary-ui/core/infer/keys';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconAudioWaveform from '~icons/lucide/audio-waveform';
	import { audioOf, type Sound } from '../infer/audio';
	import { AlbumCheck, provideAlbumCheck } from './quality-album.svelte';
	import { pictureWidth } from './quality-check.svelte';
	import QualityBadge from './QualityBadge.svelte';
	import { findingText, notCheckedText, percentText } from './quality-words';

	/**
	 * Rows that each hold a sound, played one after another: the track being played across the
	 * page with what it says about itself (and its lyrics), the songs listed under it.
	 */
	let {
		tracks,
		soundKey,
		path = [],
		depth = 0
	}: {
		tracks: Record<string, unknown>[];
		soundKey: string;
		path?: Path;
		depth?: number;
	} = $props();

	const s = settings();

	/** Each song's sound, and what the player shows of it once this page is gone. */
	const sounds = $derived(
		tracks.map((row) => {
			const v = row[soundKey];
			const sound =
				typeof v === 'string' ? audioOf(v, keyWords(soundKey), row) : undefined;
			const song: Song = {
				src: sound?.src ?? String(v),
				title: titleOf(row),
				artist: text(row.artist),
				album: text(row.album),
				cover: coverOf(row),
				lyrics: lyricsIn(row),
				local: !!sound?.local,
				onWeb: !!sound && !sound.inline && !sound.local
			};
			return { sound, song };
		})
	);
	const id = $derived(albumId(sounds.map((x) => x.song)));
	/** The page's player is on these songs: it says which plays. */
	const mine = $derived(player.album?.id === id);
	/** The track shown while the player is elsewhere. */
	let shown = $state(0);
	const at = $derived(mine ? player.at : shown);

	function play(i: number) {
		shown = i;
		if (mine && i === player.at) return;
		inBackground(
			player.start(
				{
					id,
					songs: sounds.map((x) => x.song),
					file: async (src) => s.localFile?.(src),
					mayLoad: (src) => mayLoad(s, src, 'sound')
				},
				i
			)
		);
	}

	provideQueue(
		{
			get playing() {
				return mine;
			},
			start: () => play(at)
		},
		untrack(() => path.length) + 1
	);
	// Without a status bar to stop it from, the songs stop with their page.
	onDestroy(() => {
		if (mine && !player.shownIn) player.stop();
	});

	const text = (v: unknown) =>
		typeof v === 'string' || typeof v === 'number' ? String(v) : undefined;
	const titleOf = (row: Record<string, unknown>) =>
		text(row.title)
		?? text(row.name)
		?? String(row[soundKey])
			.split(/[/\\]/)
			.at(-1)!
			.replace(/\.\w+$/, '');
	const bylineOf = (row: Record<string, unknown>) =>
		[text(row.artist), text(row.album)].filter(Boolean).join(' · ');
	const coverOf = (row: Record<string, unknown>) =>
		typeof row.cover === 'string' && row.cover.startsWith('data:image/')
			? row.cover
			: undefined;
	const lengthOf = (row: Record<string, unknown>) =>
		typeof row.duration === 'number' ? row.duration : undefined;

	const album = new AlbumCheck();
	provideAlbumCheck(album);
	onDestroy(() => album.destroy());
	let songsBox = $state<HTMLElement>();
	let playlistEl = $state<HTMLElement>();
	/** The list's width beside the song, in px, where there's room for both: room for a result line. */
	const SONGS_WIDTH = 416;
	let songsWidth = $state(SONGS_WIDTH);

	/** A sound's bytes: from the opened folder, or from the data; one on the web isn't fetched. */
	function reader(sound: Sound): (() => Promise<ArrayBuffer>) | undefined {
		if (sound.local)
			return async () => {
				const blob = await s.localFile?.(sound.src);
				if (!blob) throw new Error('not in the folder');
				return blob.arrayBuffer();
			};
		if (sound.inline) return async () => (await fetch(sound.src)).arrayBuffer();
		return undefined;
	}

	function checkAll() {
		const width = songsBox?.closest('.playlist')?.clientWidth;
		const songs = sounds.map(({ sound, song }) => ({
			src: song.src,
			read: sound && reader(sound)
		}));
		inBackground(album.run(songs, pictureWidth(width)));
	}
	const percent = $derived(percentText(album.check.progress, s.format.locale));

	const anyCover = $derived(tracks.some((r) => coverOf(r)));
	/** The caption as shown, and as a screen reader says it: "48:10" read as a length. */
	const caption = $derived.by(() => {
		const count = tracks.length;
		const n = formatCount(count, s.format.locale);
		const lengths = tracks.map(lengthOf);
		if (!lengths.every((l) => l !== undefined)) {
			const text = t('music.songs', { count, n });
			return { shown: text, said: text };
		}
		const total = lengths.reduce((a, b) => a + b, 0);
		return {
			shown: t('music.songsLength', {
				count,
				n,
				length: clock(total, false)
			}),
			said: t('music.songsLength', {
				count,
				n,
				length: spokenLength(total, false)
			})
		};
	});
</script>

<!-- The songs right of the track where there is room, else under it. -->
<section
	class="au-playlist playlist"
	bind:this={playlistEl}
	style:--songs-width="{songsWidth}px"
>
	{#key at}
		<ObjectView
			value={tracks[at]}
			path={[...path, at]}
			depth={depth + 1}
		/>
	{/key}
	<Splitter
		bind:value={songsWidth}
		min={240}
		max={720}
		reset={SONGS_WIDTH}
		step={16}
		at={(e) => (playlistEl?.getBoundingClientRect().right ?? 0) - e.clientX}
		label={t('music.resizeSongs')}
		title={appT('app.resizeSplitTitle')}
		class="songs-splitter"
	/>
	<div
		class="songs"
		bind:this={songsBox}
	>
		{#if coverOf(tracks[at])}
			<!-- The song playing, as its cover: large, over the list. -->
			<img
				class="now-cover"
				src={coverOf(tracks[at])}
				alt=""
			/>
		{/if}
		<p class="count">
			<span aria-hidden="true">{caption.shown}</span>
			<span class="sr-only">{caption.said}</span>
		</p>
		<ol class="au-tracks tracks">
			{#each tracks as row, i (i)}
				{@const cover = coverOf(row)}
				{@const byline = bylineOf(row)}
				{@const length = lengthOf(row)}
				<li>
					<button
						class={['au-track track', i === at && 'current']}
						aria-current={i === at || undefined}
						onclick={() => play(i)}
					>
						<span class="number readout">
							{#if i === at}<IconAudioLines
									class="playing"
									aria-hidden="true"
								/>{:else}{i + 1}{/if}
						</span>
						<!-- A track without a cover keeps its slot, so the titles line up. -->
						{#if cover}
							<img
								class="cover"
								src={cover}
								alt=""
							/>
						{:else if anyCover}
							<span class="cover blank"></span>
						{/if}
						<span class="names">
							<span class="title">
								{titleOf(row)}
							</span>
							{#if byline}
								<span class="byline">{byline}</span>
							{/if}
							{#if album.results[i]}
								{@const q = album.results[i]}
								<span class="quality">
									{#if q.phase === 'done'}
										<QualityBadge level={q.result.verdict.level} />
										{findingText(q.result.verdict.findings[0], s.format.locale)}
									{:else}
										{notCheckedText(q, s.format.locale)}
									{/if}
								</span>
							{/if}
						</span>
						{#if length !== undefined}
							<span class="length readout">
								<ClockTime
									seconds={length}
									short={false}
								/>
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ol>
		<!-- Under the songs, small: a step after listening, not the list's title. -->
		<div class="tool-row album-check">
			{#if album.at >= 0}
				<span
					class="readout"
					aria-live="polite"
					>{t('music.quality.checking', {
						n: album.at + 1,
						total: tracks.length
					})}{album.check.phase === 'analysing' ? ` · ${percent}` : ''}</span
				>
				<button
					class="tool-button compact"
					onclick={() => album.cancel()}>{t('music.quality.cancel')}</button
				>
			{:else}
				<button
					class="check tool-button tool-icon-button compact"
					use:tooltip={t('music.quality.checkAllTitle')}
					onclick={checkAll}
					><IconAudioWaveform aria-hidden="true" />{t(
						'music.quality.checkAll'
					)}</button
				>
			{/if}
		</div>
	</div>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.playlist {
			container-type: inline-size;
			display: flex;
			flex-direction: column;
			gap: 1.5rem;
			min-width: 0;
			@container (width >= 64rem) {
				display: grid;
				grid-template-columns: minmax(0, 1fr) auto min(var(--songs-width), 50%);
				align-items: start;
				gap: 1rem;
			}
		}
		/* Only beside the song: stacked, the list takes the whole width. */
		.playlist > :global(.songs-splitter) {
			display: none;
			@container (width >= 64rem) {
				display: block;
				align-self: stretch;
			}
		}
		.songs {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
			@container (width >= 64rem) {
				position: sticky;
				top: 0.5rem;
				max-height: calc(100vh - 4rem);
				overflow-y: auto;
			}
		}
		/* The song playing, large over the list: as wide as the list, never taller than wide. */
		.now-cover {
			width: 100%;
			max-width: 16rem;
			aspect-ratio: 1;
			margin-bottom: 0.5rem;
			border-radius: var(--radius-md);
			object-fit: cover;
		}
		.album-check {
			margin-top: 0.5rem;
			padding-inline: 0.5rem;
		}
		.check {
			gap: 0.375rem;
		}
		.quality {
			display: flex;
			align-items: baseline;
			gap: 0.375rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-ink-soft);
		}
		.count {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.tracks {
			display: flex;
			flex-direction: column;
			max-width: 48rem;
		}
		.track {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			width: 100%;
			padding: 0.375rem 0.5rem;
			border-radius: var(--radius-sm);
			text-align: left;
			&.current {
				background-color: var(--color-tint);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
		.number {
			flex-shrink: 0;
			width: 1.5rem;
			text-align: right;
		}
		.number :global(.playing) {
			margin-left: auto;
			width: 1rem;
			height: 1rem;
			color: var(--color-accent);
		}
		.cover {
			flex-shrink: 0;
			width: 2.25rem;
			height: 2.25rem;
			border-radius: var(--radius-sm);
			object-fit: cover;
			&.blank {
				background-color: var(--color-tint);
			}
		}
		.names {
			flex: 1;
			min-width: 0;
		}
		.title,
		.byline {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.title {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink);
			.current & {
				color: var(--color-accent);
			}
		}
		.byline {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.length {
			flex-shrink: 0;
		}
	}
</style>
