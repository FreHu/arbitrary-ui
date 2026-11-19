<script lang="ts">
	import { tooltip } from './tooltip';
	import type { Tone } from '@arbitrary-ui/core/infer/values';

	let {
		text,
		tone = 'neutral',
		title,
		value = text
	}: {
		text: string;
		tone?: Tone;
		title?: string;
		/** Holds the value as in the data, for CSS hooks: the same whatever language the text is in. */
		value?: string;
	} = $props();
</script>

<!-- Looks in hooks.css, on the hook classes: a column of chips repeats no class lists. -->
{#if text === ''}
	<!-- An empty pill says nothing; "" says what's there. -->
	<span class="au-null">""</span>
{:else if typeof tone === 'number'}
	<span
		class="au-chip au-chip-hue"
		data-value={value}
		use:tooltip={title}
		style:--h={tone}
	>
		{text}
	</span>
{:else}
	<span
		class="au-chip au-chip-{tone}"
		data-value={value}
		use:tooltip={title}
	>
		{text}
	</span>
{/if}
