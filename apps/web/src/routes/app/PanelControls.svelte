<!-- Panel dock and close buttons. -->
<script lang="ts">
	import IconPanelBottom from '~icons/lucide/panel-bottom';
	import IconPanelLeft from '~icons/lucide/panel-left';
	import IconX from '~icons/lucide/x';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import type { Dock } from './panel-layout.ts';

	let {
		name,
		dock,
		ondock,
		onclose
	}: {
		/** Names the panel, for its × (Close Files). */
		name: string;
		/** Says where the panel is docked; unset where it can't move (a phone's one pane at a time). */
		dock?: Dock;
		ondock: () => void;
		onclose: () => void;
	} = $props();

	const dockLabel = $derived(
		dock === 'bottom' ? t('app.dockSide') : t('app.dockBottom')
	);
</script>

<span class="panel-controls">
	{#if dock}
		<button
			class="icon-button control"
			aria-label={dockLabel}
			{@attach tooltip(() => dockLabel)}
			onclick={ondock}
		>
			{#if dock === 'bottom'}
				<IconPanelLeft aria-hidden="true" />
			{:else}
				<IconPanelBottom aria-hidden="true" />
			{/if}
		</button>
	{/if}
	<button
		class="icon-button control"
		aria-label={t('app.closePane', { name })}
		{@attach tooltip(() => t('app.closePane', { name }))}
		onclick={onclose}
	>
		<IconX aria-hidden="true" />
	</button>
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.panel-controls {
			display: flex;
			align-items: center;
			gap: 0.125rem;
			margin-left: auto;
			flex: none;
		}
		/* Under a finger: room for the last button's reach (controls.css) before the screen's edge. */
		@media (pointer: coarse) {
			.panel-controls {
				margin-inline-end: 0.5rem;
			}
		}
		.control {
			padding: 0.25rem;
			color: var(--color-muted);
			:global(svg) {
				width: 0.9375rem;
				height: 0.9375rem;
			}
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
	}
</style>
