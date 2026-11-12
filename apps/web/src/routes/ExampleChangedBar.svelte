<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Strip above an example whose hints this browser changed: Reset puts its own back. */
	let { onreset }: { onreset: () => void } = $props();
</script>

<div
	class="au-example-changed flex items-center gap-3 border-b border-line bg-accent-soft px-4 py-2 text-xs text-ink-soft print:hidden"
	role="status"
>
	<div class="min-w-0 flex-1">{t('app.exampleChanged')}</div>
	<button
		class="shrink-0 font-medium text-accent hover:underline"
		use:tooltip={t('app.resetExampleTitle')}
		onclick={onreset}
	>
		{t('app.resetExample')}
	</button>
</div>
