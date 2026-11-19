<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Shows a strip above an example whose hints this browser changed: Reset puts its own back. */
	let { onreset }: { onreset: () => void } = $props();
</script>

<div
	class="au-example-changed banner note screen-only bar"
	role="status"
>
	<div class="message">{t('app.exampleChanged')}</div>
	<button
		class="link reset"
		use:tooltip={t('app.resetExampleTitle')}
		onclick={onreset}
	>
		{t('app.resetExample')}
	</button>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.bar {
			display: flex;
			align-items: center;
			gap: 0.75rem;
		}
		.message {
			flex: 1;
			min-width: 0;
		}
		.reset {
			flex-shrink: 0;
			font-weight: 500;
		}
	}
</style>
