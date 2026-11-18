<script lang="ts">
	import { onMount } from 'svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { t } from '../i18n/index';
	import { clock } from './audio';
	import ClockTime from './ClockTime.svelte';
	import LyricText from './LyricText.svelte';
	import { player } from './player.svelte';
	import IconPause from '~icons/lucide/pause';
	import IconPlay from '~icons/lucide/play';
	import IconSkipBack from '~icons/lucide/skip-back';
	import IconSkipForward from '~icons/lucide/skip-forward';
	import IconX from '~icons/lucide/x';

	/**
	 * The song the page's player is on, in the status bar while the reader works on other files:
	 * play and pause, the song before and after, where it is, and the lyric line being sung where
	 * the bar has room for it.
	 */
	onMount(() => {
		player.shownIn++;
		return () => {
			player.shownIn--;
		};
	});

	const p = player.playback;
	const song = $derived(player.song);
	const sung = $derived(p.lines[p.current]);
	const known = $derived(Number.isFinite(p.duration) && p.duration > 0);
	const byline = $derived(
		[song?.artist, song?.album].filter(Boolean).join(' · ')
	);
</script>

{#if song}
	<div
		class="au-now-playing now"
		role="group"
		aria-label={t('music.bar.label')}
	>
		{#if song.cover}
			<img
				class="cover"
				src={song.cover}
				alt=""
			/>
		{/if}
		<button
			class="icon-button previous"
			aria-label={t('music.bar.previous')}
			use:tooltip={t('music.bar.previousTitle')}
			onclick={() => player.previous()}
		>
			<IconSkipBack aria-hidden="true" />
		</button>
		<button
			class="icon-button"
			aria-label={p.playing ? t('music.pause') : t('music.play')}
			onclick={() => player.toggle()}
		>
			{#if p.playing}<IconPause aria-hidden="true" />{:else}<IconPlay
					aria-hidden="true"
				/>{/if}
		</button>
		<button
			class="icon-button"
			aria-label={t('music.bar.next')}
			disabled={!player.hasNext}
			onclick={() => player.next()}
		>
			<IconSkipForward aria-hidden="true" />
		</button>
		<div class="what">
			<span
				class="names"
				use:tooltip={byline ? `${song.title} · ${byline}` : undefined}
			>
				<span class="title">{song.title}</span>
				{#if player.failed}
					<span class="byline">{t('music.bar.couldNotPlay')}</span>
				{:else if byline}
					<span class="byline">{byline}</span>
				{/if}
			</span>
			<input
				class="progress"
				type="range"
				min="0"
				max={known ? p.duration : 1}
				step="any"
				value={known ? p.time : 0}
				disabled={!known}
				aria-label={t('music.bar.position')}
				aria-valuetext={clock(p.time, false)}
				style:--done="{known ? (p.time / p.duration) * 100 : 0}%"
				oninput={(e) => player.seek(Number(e.currentTarget.value))}
			/>
		</div>
		<span class="clock readout">
			<ClockTime
				seconds={p.time}
				of={p.duration}
			/>
		</span>
		{#if p.lines.length}
			<p class="au-now-lyric lyric">
				{#if sung}<LyricText
						line={sung}
						time={p.time}
					/>{/if}
			</p>
		{/if}
		<button
			class="icon-button"
			aria-label={t('music.bar.stop')}
			use:tooltip={t('music.bar.stopTitle')}
			onclick={() => player.stop()}
		>
			<IconX aria-hidden="true" />
		</button>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* What shows grows with the room the bar leaves it: buttons, then the song, its time, the lyric. */
		.now {
			container-type: inline-size;
			flex: 1 1 0;
			min-width: 6rem;
			display: flex;
			align-items: center;
			gap: 0.25rem;
		}
		.icon-button :global(svg) {
			display: block;
			width: 1rem;
			height: 1rem;
		}
		.cover {
			flex-shrink: 0;
			width: 1.5rem;
			height: 1.5rem;
			border-radius: var(--radius-sm);
			object-fit: cover;
		}
		.what {
			display: flex;
			flex: 1 1 8rem;
			flex-direction: column;
			min-width: 0;
		}
		.names {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.title {
			color: var(--color-ink);
		}
		.byline {
			color: var(--color-muted);
			&::before {
				content: ' · ';
			}
		}
		/* A thin line: how far the song is, a click or a drag moves it. */
		.progress {
			appearance: none;
			width: 100%;
			height: 0.5rem;
			margin: 0;
			background: transparent;
			cursor: pointer;
			&::-webkit-slider-runnable-track {
				height: 0.1875rem;
				border-radius: 999px;
				background: linear-gradient(
					to right,
					var(--color-accent) var(--done),
					var(--color-line) var(--done)
				);
			}
			&::-webkit-slider-thumb {
				appearance: none;
				width: 0.5rem;
				height: 0.5rem;
				margin-top: -0.15625rem;
				border-radius: 50%;
				background-color: var(--color-accent);
				opacity: 0;
			}
			&:hover::-webkit-slider-thumb,
			&:focus-visible::-webkit-slider-thumb {
				opacity: 1;
			}
			&:disabled {
				cursor: default;
			}
		}
		.what,
		.clock,
		.lyric,
		.cover,
		.previous {
			display: none;
		}
		@container (width >= 12rem) {
			.what {
				display: flex;
			}
		}
		@container (width >= 16rem) {
			.previous,
			.cover {
				display: block;
			}
		}
		@container (width >= 24rem) {
			.clock {
				display: block;
				flex-shrink: 0;
				white-space: nowrap;
			}
		}
		/* The line being sung, where it has room to read: cut short past that, never wrapped. */
		@container (width >= 40rem) {
			.lyric {
				display: block;
				flex: 2 1 0;
				min-width: 0;
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
				font-size: var(--text-sm);
				line-height: var(--text-sm--line-height);
				color: var(--color-ink-soft);
				--lyric-lit: var(--color-accent);
			}
		}
	}
</style>
