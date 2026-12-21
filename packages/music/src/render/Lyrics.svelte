<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import type { Lyrics } from '../infer/lrc';
	import { t } from '../i18n/index';
	import { clock } from './audio';
	import { playbackNearby } from './playback.svelte';
	import ClockTime from './ClockTime.svelte';
	import LyricText from './LyricText.svelte';

	/**
	 * Shows synchronized lyrics: every line with its time; beside a sound, the line being sung lights
	 * up (word by word in enhanced LRC) and stays in view, and a click on a line plays from there.
	 */
	let { lyrics }: { lyrics: Lyrics } = $props();

	const playback = playbackNearby();
	const time = $derived(playback?.time ?? 0);
	const live = $derived(!!playback?.seek);
	const current = $derived(live ? (playback?.current ?? -1) : -1);

	// Taken back when these lyrics go: the next song shown in their place may have none.
	$effect(() => {
		if (!playback) return;
		const lines = lyrics.lines;
		playback.lines = lines;
		return () => {
			if (playback.lines === lines) playback.lines = [];
		};
	});

	let list = $state<HTMLElement>();
	$effect(() => {
		if (current < 0 || !list || !playback?.playing) return;
		const line = list.querySelector<HTMLElement>(`[data-line="${current}"]`);
		// The list's own scroll only, the line in its middle: scrollIntoView would scroll the page too,
		// away from where the reader is.
		if (line)
			list.scrollTo({
				top: line.offsetTop - (list.clientHeight - line.offsetHeight) / 2,
				behavior: 'smooth'
			});
	});
</script>

<ol
	bind:this={list}
	class="au-lyrics lyrics"
>
	{#each lyrics.lines as line, i (i)}
		<li
			data-line={i}
			class={['au-lyric line', i === current && 'current']}
			aria-current={i === current || undefined}
		>
			<button
				class="time"
				{@attach tooltip(() =>
					live
						? t('music.playFrom', { time: clock(line.time, false) })
						: undefined
				)}
				disabled={!live}
				onclick={() => playback?.seek?.(line.time)}
			>
				<ClockTime
					seconds={line.time}
					short={false}
				/>
			</button>
			<span class="words">
				{#if i === current}
					<LyricText
						{line}
						{time}
					/>
				{:else}
					{line.text}
				{/if}
			</span>
		</li>
	{/each}
</ol>

<style>
	@layer reset, base, components;
	@layer components {
		/* Puts `ol` in the selector so it outweighs the taller .au-aside rule in styles.css. */
		ol.lyrics {
			position: relative;
			max-width: 48rem;
			max-height: 20rem;
			overflow-y: auto;
			padding-block: 0.25rem;
		}
		.line {
			display: flex;
			align-items: baseline;
			gap: 0.75rem;
			padding: 0.125rem 0.375rem;
			border-radius: var(--radius-sm);
			color: var(--color-ink-soft);
			&.current {
				background-color: var(--color-tint);
				color: var(--color-ink);
			}
		}
		.time {
			flex-shrink: 0;
			font-family: var(--font-mono);
			font-size: 0.85em;
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
			@media (hover: hover) {
				&:hover {
					color: var(--color-accent);
				}
			}
		}
		.words {
			min-width: 0;
		}
	}
</style>
