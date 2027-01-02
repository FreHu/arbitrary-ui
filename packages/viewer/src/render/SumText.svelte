<script
	module
	lang="ts"
>
	// Shows the ∑ in a name such as "∑ Revenue" as the totals row's icon. The character stays in the
	// text, unseen, for what reads the name as text: a screen reader, a copy, a chart saved as an image,
	// a browser that draws a drop-down's options as text alone.
	import type { Snippet } from 'svelte';
	import IconSigma from '~icons/lucide/sigma';

	export { sumText };

	/** Finds a sum's sign: one before a space, as the app's messages write it, not one in a data's name. */
	const SIGN = /∑(?= )/;
</script>

{#snippet plain(text: string)}{text}{/snippet}

<!-- `draw` writes each piece of the name around its signs (a heading marks hidden characters). One
     span, so a flex parent's gap doesn't space the pieces. No room between the tags: it would be text
     of the name. -->
<!-- prettier-ignore -->
{#snippet sumText(text: string, draw: Snippet<[string]> = plain)}{#if SIGN.test(text)}<span>{#each text.split(SIGN) as part, i (i)}{#if i}<span class="sr-only">∑</span><IconSigma class="line-icon" aria-hidden="true" />{/if}{@render draw(part)}{/each}</span>{:else}{@render draw(text)}{/if}{/snippet}
