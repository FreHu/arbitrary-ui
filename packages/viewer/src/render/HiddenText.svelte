<script
	module
	lang="ts"
>
	// Prints text with the characters that make it read differently from what it holds made visible:
	// a badge for one that takes no space or turns the text's direction, a tint on an unusual space, a
	// wavy line under a letter from another script. Each character stays in the page as it is, so
	// copying the text copies what the data holds; the badge's name is drawn by CSS. HTML shown as it
	// is (markdown, colored code) gets the same marks from hidden-marks.ts.
	//
	// A snippet, not a component: every cell, key and heading goes through it, and a component per
	// cell cost about 20 µs each where clean text, nearly all of it, needs one regular-expression test.
	import { markHidden } from '@arbitrary-ui/core/infer/values/hidden-chars';
	import { badgeOf, tipOf } from './hidden-marks';
	import { tooltip } from './tooltip';

	export { hiddenText };
</script>

<!-- prettier-ignore -->
{#snippet hiddenText(text: string)}{@const runs = markHidden(text)}{#if runs}{#each runs as r, i (i)}{#if typeof r === 'string'}{r}{:else if r.kind === 'lookalike'}<mark class="au-lookalike" use:tooltip={tipOf(r)}>{r.text}</mark>{:else if r.kind === 'space'}<mark class="au-odd-space" use:tooltip={tipOf(r)}>{r.text}</mark>{:else}<mark class="au-hidden-char" data-abbr={badgeOf(r)} aria-label={badgeOf(r)} use:tooltip={tipOf(r)}><span>{r.text}</span></mark>{/if}{/each}{:else}{text}{/if}{/snippet}
