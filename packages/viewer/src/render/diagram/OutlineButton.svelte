<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconTableOfContents from '~icons/lucide/table-of-contents';
	import { tooltip } from '../tooltip.svelte.ts';
	import { outlineShown } from './outline-shown.svelte';

	const outline = outlineShown();

	/** Shows or hides the outline at the edge of a markdown page. */
	let {
		class: className
	}: {
		/** Styles it as the buttons beside it. */
		class: string;
	} = $props();
</script>

<button
	class={className}
	aria-label={t('document.outline')}
	aria-pressed={outline.shown}
	{@attach tooltip(() =>
		outline.shown ? t('document.outlineHide') : t('document.outlineShow')
	)}
	onclick={() => (outline.shown = !outline.shown)}
>
	<IconTableOfContents
		class="icon"
		aria-hidden="true"
	/>
</button>
