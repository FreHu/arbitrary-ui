<script
	module
	lang="ts"
>
	// Shows the ∑ in a name such as "∑ Revenue" as the totals row's icon. The character stays in the
	// text, unseen, for what reads the name as text: a screen reader, a copy, a chart saved as an image.
	import IconSigma from '~icons/lucide/sigma';
	import { hiddenText } from './HiddenText.svelte';

	export { sumText };
</script>

<!-- One span, so a flex parent's gap doesn't space its pieces. No room between the tags: it would be
     text of the name. -->
<!-- prettier-ignore -->
{#snippet sumText(text: string)}{#if text.includes('∑')}<span>{#each text.split('∑') as part, i (i)}{#if i}<span class="sr-only">∑</span><IconSigma class="line-icon" aria-hidden="true" />{/if}{@render hiddenText(part)}{/each}</span>{:else}{@render hiddenText(text)}{/if}{/snippet}
