<script lang="ts">
	/** Shows the bar over a file clicked beside a folder's table: its name, Open, and Close. */
	import IconX from '~icons/lucide/x';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import './segments.css';

	let {
		name,
		onopen,
		onclose
	}: {
		name?: string;
		/** Opens the file in place of the folder. */
		onopen: () => void;
		onclose: () => void;
	} = $props();
</script>

<div class="folder-bar">
	<span class="detail-name">{name}</span>
	<span class="detail-tools">
		<button
			id="detail-open"
			class="segment small-label"
			onclick={onopen}
		>
			{t('app.detailOpen')}
		</button>
		<button
			id="detail-close"
			class="icon-button"
			use:tooltip={t('app.detailClose')}
			onclick={onclose}
		>
			<IconX aria-hidden="true" />
			<span class="sr-only">{t('app.detailClose')}</span>
		</button>
	</span>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.folder-bar {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.5rem;
			padding: 0.375rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
		}
		.detail-name {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-sm);
		}
		.detail-tools {
			display: flex;
			flex-shrink: 0;
			align-items: center;
			gap: 0.25rem;
		}
	}
</style>
