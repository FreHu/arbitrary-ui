<script lang="ts">
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import { fallbackChain } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { DisplaySettings } from '../settings.svelte';
	import { below, floating } from './floating';
	import { tooltip } from './tooltip';

	/**
	 * The button that opens the reader's display settings, and the settings: colours, fonts,
	 * language, how numbers and dates are written, headings, images and sounds from the web. One
	 * for every host, so the web app and the extension's panels offer the same.
	 */
	let {
		settings,
		addedLanguages = [],
		savesView = false,
		class: buttonClass = ''
	}: {
		settings: DisplaySettings;
		/** Languages the host has beyond the bundled ones (the reader's own `xx.ui.json` files). */
		addedLanguages?: string[];
		/** The host writes table changes into hints, so it offers to do so at once. */
		savesView?: boolean;
		/** The button's classes, to match the host's other buttons. */
		class?: string;
	} = $props();

	const LOCALES = [
		'en-US',
		'en-GB',
		'de-DE',
		'fr-FR',
		'cs-CZ',
		'sk-SK',
		'pl-PL',
		'uk-UA',
		'ja-JP',
		'ar-EG',
		'hi-IN'
	];
	/** A locale named in its own language: Čeština, Deutsch (Österreich). */
	const endonym = (tag: string) => {
		try {
			return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
		} catch {
			return tag;
		}
	};
	const languages = $derived([
		...LOCALES,
		...addedLanguages.filter(
			(l) => !LOCALES.some((x) => fallbackChain(x).includes(l))
		)
	]);

	/** Where the popup opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();

	const control = 'rounded-md border border-line bg-surface px-2 py-1 text-xs';
	const field =
		'flex flex-col gap-1 text-xs font-medium text-ink-soft [&_select]:font-normal [&_select]:text-ink';
</script>

<button
	bind:this={button}
	class="inline-flex items-center {buttonClass}"
	aria-expanded={at !== undefined}
	use:tooltip={t('app.displaySettingsTitle')}
	onclick={() => (at = at ? undefined : below(button!))}
>
	<IconSlidersHorizontal
		class="size-3.5"
		aria-hidden="true"
	/>
	<span class="sr-only">{t('app.displaySettings')}</span>
</button>
{#if at}
	<div
		use:floating={{
			...at,
			anchor: button,
			onclose: () => (at = undefined),
			focus: 'select'
		}}
		class="fixed z-50 flex w-64 flex-col gap-3 rounded-lg border border-line bg-surface p-3 shadow-lg"
		role="dialog"
		aria-label={t('app.displaySettings')}
		tabindex="-1"
	>
		<label class={field}>
			{t('app.theme')}
			<select
				bind:value={settings.theme}
				class={control}
			>
				<option value="system">{t('app.themeSystem')}</option>
				<option value="light">{t('app.themeLight')}</option>
				<option value="dark">{t('app.themeDark')}</option>
			</select>
		</label>
		<label
			class={field}
			use:tooltip={t('app.fontsTitle')}
		>
			{t('app.fonts')}
			<select
				bind:value={settings.fonts}
				class={control}
			>
				<option value="app">{t('app.fontsApp')}</option>
				<option value="system">{t('app.fontsSystem')}</option>
			</select>
		</label>
		<label class={field}>
			{t('settings.language')}
			<select
				bind:value={settings.locale}
				class={control}
			>
				<option value="">{t('settings.browserLanguage')}</option>
				{#each languages as id (id)}<option value={id}>
						{endonym(id)}
					</option>{/each}
			</select>
		</label>
		<label class={field}>
			{t('settings.dataFormat')}
			<select
				bind:value={settings.dataLocale}
				class={control}
			>
				<option value="">{t('settings.formatsAsLanguage')}</option>
				{#each LOCALES as id (id)}<option value={id}>
						{endonym(id)}
					</option>{/each}
			</select>
		</label>
		<label class={field}>
			{t('app.timeZone')}
			<select
				bind:value={settings.timeZone}
				class={control}
			>
				<option value="">{t('app.localTime')}</option>
				<option value="UTC">UTC</option>
			</select>
		</label>
		<label
			class={field}
			use:tooltip={t('app.dateStyleTitle')}
		>
			{t('app.dateStyle')}
			<select
				bind:value={settings.dates}
				class={control}
			>
				<option value="absolute">{t('app.exactDates')}</option>
				<option value="relative">{t('app.relativeDates')}</option>
			</select>
		</label>
		<label
			class={field}
			use:tooltip={t('app.headingsTitle')}
		>
			{t('app.headings')}
			<select
				bind:value={settings.keys}
				class={control}
			>
				<option value="labels">{t('app.headingsLabels')}</option>
				<option value="names">{t('common.propertyNames')}</option>
			</select>
		</label>
		<label
			class="flex items-center gap-2 text-xs"
			use:tooltip={t('webMedia.settingTitle')}
		>
			<input
				type="checkbox"
				bind:checked={settings.webMediaOn}
				class="accent-accent-solid"
			/>
			{t('webMedia.setting')}
		</label>
		{#if savesView}
			<label
				class="flex items-center gap-2 text-xs"
				use:tooltip={t('app.saveViewSettingTitle')}
			>
				<input
					type="checkbox"
					bind:checked={settings.savesView}
					class="accent-accent-solid"
				/>
				{t('app.saveViewSetting')}
			</label>
		{/if}
	</div>
{/if}
