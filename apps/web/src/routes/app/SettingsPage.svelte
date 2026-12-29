<script lang="ts">
	/**
	 * Shows the reader's settings as a page of their own, opened from the home page or the top bar:
	 * the viewer's display settings (DisplaySettingsFields, which the extension's panels show in a
	 * popup), with after which updates What's new opens by itself among them.
	 */
	import { dateFormat } from '@arbitrary-ui/core/i18n/intl';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { ask } from './ask.svelte';
	import IconKeyRound from '~icons/lucide/key-round';
	import IconRotateCcw from '~icons/lucide/rotate-ccw';
	import DisplaySettingsFields from '@arbitrary-ui/viewer/render/DisplaySettingsFields.svelte';
	import type { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import type { License } from '#web/license.svelte.ts';
	import { startOver } from '#web/start-over.ts';
	import type { ChangelogSeen } from '#web/changelog/changelog-seen.svelte.ts';
	import WhatsNewField from '@arbitrary-ui/viewer/changelog/WhatsNewField.svelte';

	let {
		display,
		addedLanguages,
		license,
		whatsNew,
		closeDocument
	}: {
		display: DisplaySettings;
		/** Lists languages the reader's own catalogs add. */
		addedLanguages: string[];
		/** Holds the license key and what checking it found. */
		license: License;
		/** Holds after which updates What's new opens by itself. */
		whatsNew: ChangelogSeen;
		/** Closes the open document, asking about unsaved changes; false where the reader stays on it. */
		closeDocument: () => Promise<boolean>;
	} = $props();

	const day = (date: string) =>
		dateFormat(uiLanguage(), { dateStyle: 'long', timeZone: 'UTC' }).format(
			Date.parse(`${date}T00:00:00Z`)
		);
	/** Says what the key in force is, under its field. */
	const status = $derived.by(() => {
		const c = license.check;
		if (!c) return t('license.noKey');
		if (c.valid)
			return t('license.valid', {
				licensee: c.license.licensee,
				date: day(c.license.expires)
			});
		if (c.reason === 'expired' && c.license)
			return t('license.expired', {
				licensee: c.license.licensee,
				date: day(c.license.expires)
			});
		return c.reason === 'malformed'
			? t('license.malformed')
			: t('license.signature');
	});
	const keyId = $props.id();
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
			{t('common.settings')}
		</h2>
		<DisplaySettingsFields
			settings={display}
			{addedLanguages}
			savesView
			exportsPages
		>
			{#snippet hostSettings()}
				<WhatsNewField bind:after={whatsNew.after} />
			{/snippet}
		</DisplaySettingsFields>
		{#if license.selfHosted}
			<section
				class="part"
				aria-labelledby="{keyId}-heading"
			>
				<h3
					id="{keyId}-heading"
					class="settings-title"
				>
					<IconKeyRound
						class="line-icon"
						aria-hidden="true"
					/>
					{t('license.heading')}
				</h3>
				<label
					class="field"
					for={keyId}
				>
					{t('license.keyLabel')}
				</label>
				<textarea
					id={keyId}
					class="form-control key"
					rows="3"
					spellcheck="false"
					autocomplete="off"
					aria-describedby="{keyId}-status {keyId}-hint"
					value={license.typed}
					oninput={(e) => inBackground(license.setTyped(e.currentTarget.value))}
				></textarea>
				<p
					id="{keyId}-status"
					class={['status', { bad: license.check?.valid === false }]}
					aria-live="polite"
				>
					{status}
					{#if license.fromFile}{t('license.fromFile')}{/if}
				</p>
				<p
					id="{keyId}-hint"
					class="hint"
				>
					{t('license.keyHint')}
				</p>
			</section>
		{/if}
		<section
			class="part"
			aria-labelledby="{keyId}-start-over"
		>
			<h3
				id="{keyId}-start-over"
				class="settings-title"
			>
				<IconRotateCcw
					class="line-icon"
					aria-hidden="true"
				/>
				{t('settings.startOver')}
			</h3>
			<p class="hint">{t('settings.startOverHint')}</p>
			<button
				class="secondary-button own-width"
				onclick={startInBackground(async () => {
					const yes = await ask({
						title: t('settings.startOver'),
						body: t('settings.startOverConfirm'),
						yes: t('settings.startOver'),
						danger: true
					});
					if (!yes || !(await closeDocument())) return;
					await startOver();
					// Reloads without the address's query, so nothing it names opens again.
					location.assign(location.pathname);
				})}
			>
				{t('settings.startOver')}
			</button>
		</section>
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
		/* A section below the display settings: the license key, starting over. */
		.part {
			display: flex;
			flex-direction: column;
			gap: 0.375rem;
			margin-top: 1.25rem;
			padding-top: 1rem;
			border-top: 1px solid var(--color-line);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		/* The button keeps its own width, not the column's. */
		.own-width {
			align-self: flex-start;
		}
		/* As far from its first line as the display settings' headings are. */
		.part .settings-title {
			margin-bottom: 0.375rem;
		}
		/* A page has room for larger headings than a popup. */
		.settings-page :global(.settings-title) {
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
		}

		.key {
			width: 100%;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			word-break: break-all;
		}
		.status.bad {
			color: var(--color-bad-ink);
		}
		.hint {
			color: var(--color-muted);
		}
		.settings-page :global(.field :is(select, button.form-control)) {
			width: 100%;
			font-size: inherit;
			line-height: inherit;
		}
	}
</style>
