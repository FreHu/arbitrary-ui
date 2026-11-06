<script lang="ts">
	import type { LyricLine } from '@arbitrary-ui/core/infer/lrc';

	/** A lyric line, its words lit (`lit`, the accent unless given) as `time` passes them when the LRC times words. */
	let {
		line,
		time,
		lit = 'text-accent'
	}: { line: LyricLine; time: number; lit?: string } = $props();
</script>

{#if line.words}
	{#each line.words as w, j (j)}{j ? ' ' : ''}
		<span class={w.time <= time ? lit : ''}>
			{w.text}
		</span>{/each}
{:else}
	{line.text}
{/if}
