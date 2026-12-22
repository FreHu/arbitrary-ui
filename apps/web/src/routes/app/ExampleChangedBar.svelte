<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';

	/** Shows a strip above an example whose options this browser changed: Reset puts its own back. */
	let { onreset }: { onreset: () => void } = $props();
</script>

<Banner
	tone="note"
	centered
	class="au-example-changed"
>
	{t('app.exampleChanged')}
	{#snippet actions()}
		<button
			class="link reset"
			{@attach tooltip(() => t('app.resetExampleTitle'))}
			onclick={onreset}
		>
			{t('app.resetExample')}
		</button>
	{/snippet}
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		.reset {
			font-weight: var(--weight-medium);
		}
	}
</style>
