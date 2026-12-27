<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		WHATS_NEW_AFTER,
		type WhatsNewAfter
	} from '@arbitrary-ui/core/changelog/whats-new';
	import IconMegaphone from '~icons/lucide/megaphone';

	/**
	 * Offers after which updates What's new shows by itself, as a section of the display settings
	 * (DisplaySettingsFields' `hostSettings`, whose look it takes) or a settings page.
	 */
	let {
		after = $bindable()
	}: {
		after: WhatsNewAfter;
	} = $props();

	const LABELS = {
		major: 'changelog.afterMajor',
		minor: 'changelog.afterMinor',
		patch: 'changelog.afterPatch',
		never: 'changelog.afterNever'
	} as const;
</script>

<fieldset class="section">
	<legend class="settings-title">
		<IconMegaphone
			class="line-icon"
			aria-hidden="true"
		/>
		{t('changelog.section')}
	</legend>
	<label class="field small-label">
		{t('changelog.title')}
		<select
			bind:value={after}
			class="form-control"
		>
			{#each WHATS_NEW_AFTER as value (value)}
				<option {value}>{t(LABELS[value])}</option>
			{/each}
		</select>
	</label>
</fieldset>
