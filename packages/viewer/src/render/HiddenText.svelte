<script
	module
	lang="ts"
>
	// Marks invisible/look-alike characters without altering copied text. Snippet, not component, for cell perf.
	import { markHidden } from '@arbitrary-ui/core/infer/values/hidden-chars';
	import { badgeOf, tipOf } from './hidden-marks';
	import { tooltip } from './tooltip.svelte.ts';

	export { hiddenText };
</script>

<!-- prettier-ignore -->
{#snippet hiddenText(text: string)}{const runs = $derived(markHidden(text))}{#if runs}{#each runs as r, i (i)}{#if typeof r === 'string'}{r}{:else if r.kind === 'lookalike'}<mark class="au-lookalike" {@attach tooltip(() => tipOf(r))}>{r.text}</mark>{:else if r.kind === 'space'}<mark class="au-odd-space" {@attach tooltip(() => tipOf(r))}>{r.text}</mark>{:else}<mark class="au-hidden-char" data-abbr={badgeOf(r)} aria-label={badgeOf(r)} {@attach tooltip(() => tipOf(r))}><span>{r.text}</span></mark>{/if}{/each}{:else}{text}{/if}{/snippet}
