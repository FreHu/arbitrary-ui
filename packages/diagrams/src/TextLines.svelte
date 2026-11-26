<script lang="ts">
	import { LINE } from './measure';

	/** Draws lines of text centered on the point it's drawn at, each under the last. */
	let { lines, class: className }: { lines: string[]; class?: string } =
		$props();
</script>

<text
	class={className}
	y={`${-((lines.length - 1) * LINE) / 2}em`}
>
	{#each lines as l, k (k)}
		<tspan
			x="0"
			dy={k ? `${LINE}em` : undefined}
		>
			{l}
		</tspan>
	{/each}
</text>
