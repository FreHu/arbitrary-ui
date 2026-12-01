<script lang="ts">
	import IconX from '~icons/lucide/x';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Closes a chart a table opened, named by the chart's title: several can be open at once. */
	let { title, onclose }: { title: string; onclose: () => void } = $props();
</script>

<button
	class="icon-button close"
	onclick={onclose}
	aria-label={t('chart.close', { title })}
>
	<IconX
		class="icon"
		aria-hidden="true"
	/>
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.close {
			margin-left: auto;
			padding: 0 0.375rem;
		}
		/* The icon is the child component's element: scoping doesn't reach it. */
		.close :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
	}
</style>
