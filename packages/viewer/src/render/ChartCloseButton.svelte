<script lang="ts">
	import IconX from '~icons/lucide/x';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Closes a chart a table opened, named by the chart's title: several can be open at once. */
	let { title, onclose }: { title: string; onclose: () => void } = $props();
</script>

<button
	class="ml-auto rounded px-1.5 text-muted hover:bg-tint hover:text-ink-soft"
	onclick={onclose}
	aria-label={t('chart.close', { title })}
>
	<IconX
		class="size-3.5"
		aria-hidden="true"
	/>
</button>
