<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import type { Lyrics } from '../infer/lrc';
	import { t } from '../i18n/index';
	import { clock } from './audio';
	import { playbackNearby } from './playback.svelte';
	import ClockTime from './ClockTime.svelte';
	import LyricText from './LyricText.svelte';

	/**
	 * Synchronized lyrics: every line with its time; beside a sound, the line being sung lights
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
	class="au-lyrics relative max-h-80 max-w-3xl overflow-y-auto py-1"
>
	{#each lyrics.lines as line, i (i)}
		<li
			data-line={i}
			class="au-lyric flex items-baseline gap-3 rounded px-1.5 py-0.5 {i
			=== current
				? 'bg-tint text-ink'
				: 'text-ink-soft'}"
			aria-current={i === current || undefined}
		>
			<button
				class="shrink-0 font-mono text-[0.85em] text-muted tabular-nums hover:text-accent"
				use:tooltip={live
					? t('music.playFrom', { time: clock(line.time, false) })
					: undefined}
				disabled={!live}
				onclick={() => playback?.seek?.(line.time)}
			>
				<ClockTime
					seconds={line.time}
					short={false}
				/>
			</button>
			<span class="min-w-0">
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
