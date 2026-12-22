<script lang="ts">
	import type { QualityResult } from './quality-check.svelte';
	import QualityPicture from './QualityPicture.svelte';
	import { findingText, formatLine } from './quality-words';
	import QualityBadge from './QualityBadge.svelte';

	/** Shows what a quality check found: the verdict and its findings, the format, the picture as evidence. */
	let {
		result,
		locale
	}: { result: QualityResult; locale: string | undefined } = $props();

	const [headline, ...notes] = $derived(result.verdict.findings);
</script>

<section class="au-quality-report report">
	<p class="headline">
		<QualityBadge level={result.verdict.level} />
		<span>{findingText(headline, locale)}</span>
	</p>
	{#each notes as note, i (i)}
		<p class="note">{findingText(note, locale)}</p>
	{/each}
	<p class="readout">{formatLine(result.format, locale)}</p>
	<QualityPicture
		analysis={result.analysis}
		{locale}
	/>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.report {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
		}
		.headline {
			display: flex;
			align-items: baseline;
			gap: 0.5rem;
			font-weight: var(--weight-medium);
			color: var(--color-ink);
		}
		.note {
			color: var(--color-ink-soft);
		}
	}
</style>
