<script lang="ts">
	import { tooltip } from './tooltip.svelte.ts';
	import { hiddenText } from './HiddenText.svelte';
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
		/** Holds the value as in the data: hidden characters are marked only where the text is it. */
		value?: string;
	} = $props();
</script>

<!-- A label the options gave the value is the option writer's text: only the data's own is marked. -->
{#snippet shown()}
	{#if text === value}{@render hiddenText(text)}{:else}{text}{/if}
{/snippet}

<!-- Looks in hooks.css, on the hook classes: a column of chips repeats no class lists. -->
{#if text === ''}
	<!-- An empty pill says nothing; "" says what's there. -->
	<span class="au-null">""</span>
{:else if typeof tone === 'number'}
	<span
		class="au-chip au-chip-hue"
		{@attach tooltip(() => title)}
		style:--h={tone}
	>
		{@render shown()}
	</span>
{:else}
	<span
		class="au-chip au-chip-{tone}"
		{@attach tooltip(() => title)}
	>
		{@render shown()}
	</span>
{/if}
