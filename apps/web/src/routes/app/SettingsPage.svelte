<script lang="ts">
	/**
	 * Shows the reader's settings as a page of their own, opened from the home page or the top bar:
	 * the viewer's display settings (DisplaySettingsFields, which the extension's panels show in a
	 * popup), then what only the web app does.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import DisplaySettingsFields from '@arbitrary-ui/viewer/render/DisplaySettingsFields.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import type { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';

	let {
		display,
		addedLanguages,
		fileClick = $bindable()
	}: {
		display: DisplaySettings;
		/** Lists languages the reader's own catalogs add. */
		addedLanguages: string[];
		/** Holds what a click on a file in a folder does. */
		fileClick: 'beside' | 'open';
	} = $props();
</script>

<section
	class="settings-page"
	aria-labelledby="settings-heading"
>
	<div class="column">
		<h2
			id="settings-heading"
			class="heading"
		>
			{t('settings.title')}
		</h2>
		<DisplaySettingsFields
			settings={display}
			{addedLanguages}
			savesView
		>
			{#snippet hostSettings()}
				<fieldset class="section">
					<legend class="section-title">{t('settings.sectionFolders')}</legend>
					<label
						class="field small-label"
						use:tooltip={t('app.fileClickTitle')}
					>
						{t('app.fileClick')}
						<select
							id="file-click"
							bind:value={fileClick}
							class="form-control"
						>
							<option value="beside">{t('app.fileClickBeside')}</option>
							<option value="open">{t('app.fileClickOpen')}</option>
						</select>
					</label>
				</fieldset>
			{/snippet}
		</DisplaySettingsFields>
	</div>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		/* Fills the main area, scrolling on its own: however large the text, every setting is reachable. */
		.settings-page {
			flex: 1;
			min-width: 0;
			min-height: 0;
			overflow-y: auto;
			padding: 1.5rem 1rem 3rem;
			background-color: var(--color-surface);
		}
		.column {
			max-width: 32rem;
			margin-inline: auto;
		}
		.heading {
			margin-bottom: 1.5rem;
			font-size: var(--text-xl);
			line-height: var(--text-xl--line-height);
			font-weight: 600;
		}
		/* A page has room: labels and fields at the text's own size, not a popup's small one. */
		.settings-page :global(:is(.field, .check)) {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.settings-page :global(.field select) {
			width: 100%;
			font-size: inherit;
			line-height: inherit;
		}
	}
</style>
