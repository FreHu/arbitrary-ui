<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/**
	 * Strip above the preview while what the reader changed in its tables isn't in the hints:
	 * Save to hints writes it there, Always save does so and turns on saving at once for every
	 * file, Discard goes back to what the hints say.
	 */
	let {
		invalid = false,
		onsave,
		onalways,
		ondiscard
	}: {
		/** The hints aren't JSON, so nothing can be written into them. */
		invalid?: boolean;
		onsave: () => void;
		/** Unset where the host keeps no such setting. */
		onalways?: () => void;
		ondiscard: () => void;
	} = $props();
</script>

<div
	class="au-save-view flex items-center gap-3 border-b border-line bg-accent-soft px-4 py-2 text-xs text-ink-soft print:hidden"
	role="status"
>
	<div class="min-w-0 flex-1">{t('app.viewNotInHints')}</div>
	<button
		class="shrink-0 font-medium text-accent hover:underline disabled:opacity-50 disabled:hover:no-underline"
		disabled={invalid}
		use:tooltip={invalid ? t('app.saveViewInvalid') : t('app.saveViewTitle')}
		onclick={onsave}
	>
		{t('app.saveView')}
	</button>
	{#if onalways}
		<button
			class="shrink-0 hover:underline disabled:opacity-50 disabled:hover:no-underline"
			disabled={invalid}
			use:tooltip={invalid
				? t('app.saveViewInvalid')
				: t('app.saveViewAlwaysTitle')}
			onclick={onalways}
		>
			{t('app.saveViewAlways')}
		</button>
	{/if}
	<button
		class="shrink-0 hover:underline"
		use:tooltip={t('app.discardViewTitle')}
		onclick={ondiscard}
	>
		{t('app.discardView')}
	</button>
</div>
