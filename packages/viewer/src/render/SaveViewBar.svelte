<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/**
	 * Shows a strip above the preview while what the reader changed in its tables isn't saved: Save view
	 * writes it into the aui file, Always save does so and turns on saving at once for every file,
	 * Discard goes back to what the aui file says.
	 */
	let {
		file,
		invalid = false,
		onsave,
		onalways,
		ondiscard
	}: {
		/** Names the aui file the view is saved into, `orders.aui.json`; unset, the host asks for one. */
		file?: string;
		/** The options aren't JSON, so nothing can be written into them. */
		invalid?: boolean;
		onsave: () => void;
		/** Is left unset where the host keeps no such setting. */
		onalways?: () => void;
		ondiscard: () => void;
	} = $props();
	/** Says where Save view writes: into the file, or that it asks which one first. */
	const saveTitle = $derived(
		file ? t('app.saveViewTitle', { file }) : t('app.saveViewPickTitle')
	);
</script>

<div
	class="au-save-view banner note screen-only bar"
	role="status"
>
	<div class="message">{t('app.viewNotInOptions')}</div>
	<button
		class="link action save"
		disabled={invalid}
		use:tooltip={invalid
			? t('app.saveViewInvalid', { file: file ?? '' })
			: saveTitle}
		onclick={onsave}
	>
		{t('app.saveView')}
	</button>
	{#if onalways}
		<button
			class="action"
			disabled={invalid}
			use:tooltip={invalid
				? t('app.saveViewInvalid', { file: file ?? '' })
				: t('app.saveViewAlwaysTitle')}
			onclick={onalways}
		>
			{t('app.saveViewAlways')}
		</button>
	{/if}
	<button
		class="action"
		use:tooltip={file
			? t('app.discardViewTitle', { file })
			: t('app.discardViewAsOpened')}
		onclick={ondiscard}
	>
		{t('app.discardView')}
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
		.action {
			flex-shrink: 0;
			&:disabled {
				opacity: 0.5;
			}
			@media (hover: hover) {
				&:hover {
					text-decoration-line: underline;
				}
				&:disabled:hover {
					text-decoration-line: none;
				}
			}
		}
		.save {
			font-weight: 500;
		}
	}
</style>
