<script lang="ts">
	import type { LyricLine } from '../infer/lrc';

	/**
	 * Shows a lyric line, its words lit as `time` passes them when the LRC times words: in the accent,
	 * or in `--lyric-lit` where a parent sets it.
	 */
	let { line, time }: { line: LyricLine; time: number } = $props();
</script>

{#if line.words}
	{#each line.words as w, j (j)}{j ? ' ' : ''}
		<span class={{ lit: w.time <= time }}>
			{w.text}
		</span>{/each}
{:else}
	{line.text}
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.lit {
			color: var(--lyric-lit, var(--color-accent));
		}
	}
</style>
