<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fallbackChain } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { browserFormats, settingsFormats, UI_LANGUAGES } from '../locales';
	import {
		DEFAULT_THEME,
		PAGE_SIZE_CHOICES,
		SAMPLE_SIZE_CHOICES,
		type DisplaySettings,
		type HostSetting
	} from '../settings.svelte';
	import {
		badgesOf,
		builtInThemes,
		type Badge,
		type Theme
	} from '../themes/index';
	import { below } from './floating';
	import { formatName, formatRows, isSameFormat } from './format-list';
	import FormatPicker from './FormatPicker.svelte';
	import { tooltip } from './tooltip.svelte.ts';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconLanguages from '~icons/lucide/languages';
	import IconPalette from '~icons/lucide/palette';
	import IconSave from '~icons/lucide/save';
	import IconShield from '~icons/lucide/shield';
	import IconTable from '~icons/lucide/table';
	import IconX from '~icons/lucide/x';

	/**
	 * Shows the reader's display settings as fields, in sections: appearance, language and formats,
	 * tables, saving and exporting, privacy, then the host's own. A popup (DisplaySettingsMenu) or a
	 * page of the host's holds them; they lay themselves out in one column, as wide as that gives
	 * them.
	 */
	let {
		settings,
		addedLanguages = [],
		savesView = false,
		exportsPages = false,
		omit = [],
		hostSettings
	}: {
		settings: DisplaySettings;
		/** Lists languages the host has beyond the bundled ones (the reader's own `xx.ui.json` files). */
		addedLanguages?: string[];
		/** The host writes table changes into options, so it offers to do so at once. */
		savesView?: boolean;
		/** The host exports pages, so it offers what an exported page is drawn in. */
		exportsPages?: boolean;
		/**
		 * Lists settings the host keeps in a place of its own, not offered here: VS Code's color theme,
		 * fonts, display language and settings.
		 */
		omit?: readonly HostSetting[];
		/** Adds sections of the host's own, after the viewer's: what only it does (the web app's folders). */
		hostSettings?: Snippet;
	} = $props();

	const offered = (setting: HostSetting) => !omit.includes(setting);
	/** Offers what fonts an export carries. With the system's fonts picked, every page has those. */
	const exportsFonts = $derived(exportsPages && settings.fonts !== 'system');

	/** Names a locale in its own language: Čeština, Deutsch (Österreich). */
	const endonym = (tag: string) => {
		try {
			return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
		} catch {
			return tag;
		}
	};
	/**
	 * Lists UI languages the host can offer: the bundled ones, whatever the reader's own catalogs add, and
	 * a pick from before the split (or from a host) that would otherwise leave the picker blank.
	 */
	const languages = $derived.by(() => {
		const offered: string[] = [...UI_LANGUAGES];
		const add = (language: string) => {
			if (!offered.includes(language)) offered.push(language);
		};
		if (settings.pickedLanguage) add(settings.pickedLanguage);
		for (const l of addedLanguages)
			if (!UI_LANGUAGES.some((x) => fallbackChain(x).includes(l))) add(l);
		return offered;
	});
	const id = $props.id();
	const formats = settingsFormats();
	/** Names the format picked, as its line in the picker does. */
	const formatPicked = $derived.by(() => {
		const { pickedLocale } = settings;
		if (!pickedLocale) return t('settings.formatsAsLanguage');
		const row = formatRows([...new Set([...formats, pickedLocale])]).find((r) =>
			isSameFormat(r.tag, pickedLocale)
		);
		return row ? formatName(row) : pickedLocale;
	});
	/** Holds where the picker of formats opens; undefined while it's closed. */
	let pickingAt = $state<{ x: number; y: number }>();
	let formatButton = $state<HTMLButtonElement>();
	/** Lists the themes as the picker groups them: built in, then the host's own groups. */
	const themeGroups = $derived([
		{ label: t('app.builtInThemes'), themes: builtInThemes },
		...settings.ownThemes
	]);
	/** Words each badge a theme can carry, after its name in the picker. */
	const BADGE_WORDS = {
		'aa-contrast': () => t('app.themeAaContrast'),
		'color-vision': () => t('app.themeColorVision')
	} satisfies Record<Badge, () => string>;
	/** Names a theme in the picker with what it meets: "Slate · AA contrast". */
	const optionName = (th: Theme) =>
		[th.name, ...badgesOf(th).map((b) => BADGE_WORDS[b]())].join(' · ');
</script>

<div class="settings-fields">
	<fieldset class="section">
		<legend class="settings-title">
			<IconPalette
				class="line-icon"
				aria-hidden="true"
			/>
			{t('settings.sectionAppearance')}
		</legend>
		<!-- The theme, then light or dark, on one line: two short picks of how it looks. -->
		<div class="pair">
			{#if offered('theme')}
				<label class="field small-label">
					{t('app.theme')}
					<!-- A folder's theme whose folder isn't open shows as Slate, which the page draws, and stays kept. -->
					<select
						bind:value={
							() =>
								settings.themes.some((th) => th.id === settings.theme)
									? settings.theme
									: DEFAULT_THEME,
							(v) => (settings.theme = v)
						}
						class="form-control"
					>
						<!-- Grouped only when the reader has themes of their own: built in says nothing alone. -->
						{#if settings.ownThemes.length}
							{#each themeGroups as g (g.label)}<optgroup label={g.label}>
									{#each g.themes as th (th.id)}<option value={th.id}>
											{optionName(th)}
										</option>{/each}
								</optgroup>{/each}
						{:else}
							{#each builtInThemes as th (th.id)}<option value={th.id}>
									{optionName(th)}
								</option>{/each}
						{/if}
					</select>
				</label>
			{/if}
			{#if offered('colorScheme')}
				<label class="field small-label">
					{t('app.colorScheme')}
					<select
						bind:value={settings.colorScheme}
						class="form-control"
					>
						<option value="system">{t('app.colorSchemeSystem')}</option>
						<option value="light">{t('app.colorSchemeLight')}</option>
						<option value="dark">{t('app.colorSchemeDark')}</option>
					</select>
				</label>
			{/if}
		</div>
		{#if offered('fonts')}
			<label
				class="field small-label"
				{@attach tooltip(() => t('app.fontsTitle'))}
			>
				{t('app.fonts')}
				<select
					bind:value={settings.fonts}
					class="form-control"
				>
					<option value="app">{t('app.fontsApp')}</option>
					<option value="system">{t('app.fontsSystem')}</option>
				</select>
			</label>
		{/if}
		<div class="pair wide">
			<label
				class="field small-label"
				{@attach tooltip(() => t('app.textSizeTitle'))}
			>
				{t('app.textSize')}
				<select
					bind:value={settings.textSize}
					class="form-control"
				>
					<option value="small">{t('app.textSizeSmall')}</option>
					<option value="default">{t('app.textSizeMedium')}</option>
					<option value="large">{t('app.textSizeLarge')}</option>
					<option value="larger">{t('app.textSizeLarger')}</option>
				</select>
			</label>
			<label
				class="field small-label"
				{@attach tooltip(() => t('app.pageWidthTitle'))}
			>
				{t('app.pageWidth')}
				<select
					bind:value={settings.pageWidth}
					class="form-control"
				>
					<option value="column">{t('app.pageWidthColumn')}</option>
					<option value="full">{t('app.pageWidthFull')}</option>
				</select>
			</label>
		</div>
	</fieldset>

	<fieldset class="section">
		<legend class="settings-title">
			<IconLanguages
				class="line-icon"
				aria-hidden="true"
			/>
			{t('settings.sectionLanguage')}
		</legend>
		<!-- The UI's language, then the data's number and date format, on one line. -->
		<div class="pair">
			{#if offered('language')}
				<label class="field small-label">
					{t('common.language')}
					<select
						bind:value={settings.pickedLanguage}
						class="form-control"
					>
						<option value="">{t('settings.browserLanguage')}</option>
						{#each languages as id (id)}<option value={id}>
								{endonym(id)}
							</option>{/each}
					</select>
				</label>
			{/if}
			<label class="field small-label">
				<span id="{id}-format">{t('settings.dataFormat')}</span>
				<!-- Drawn as the selects beside it: its list has a search, which theirs can't. -->
				<button
					bind:this={formatButton}
					type="button"
					class="form-control format"
					aria-labelledby="{id}-format {id}-format-picked"
					aria-haspopup="dialog"
					aria-expanded={pickingAt !== undefined}
					onclick={() =>
						(pickingAt = pickingAt ? undefined : below(formatButton!))}
				>
					<span
						id="{id}-format-picked"
						class="format-name"
					>
						{formatPicked}
					</span>
					<IconChevronDown
						class="chevron"
						aria-hidden="true"
					/>
				</button>
			</label>
		</div>
		{#if pickingAt}
			<FormatPicker
				{...pickingAt}
				anchor={formatButton}
				label={t('settings.dataFormat')}
				none={t('settings.formatsAsLanguage')}
				{formats}
				top={browserFormats(formats, navigator.languages)}
				current={settings.pickedLocale || undefined}
				onpick={(tag) => (settings.pickedLocale = tag ?? '')}
				onclose={() => (pickingAt = undefined)}
			/>
		{/if}
		<!-- How dates read: their time zone, then exact or relative, on one line. -->
		<div class="pair">
			<label class="field small-label">
				{t('app.timeZone')}
				<select
					bind:value={settings.timeZone}
					class="form-control"
				>
					<option value="">{t('app.localTime')}</option>
					<option value="UTC">UTC</option>
				</select>
			</label>
			<label
				class="field small-label"
				{@attach tooltip(() => t('app.dateStyleTitle'))}
			>
				{t('app.dateStyle')}
				<select
					bind:value={settings.dates}
					class="form-control"
				>
					<option value="absolute">{t('app.exactDates')}</option>
					<option value="relative">{t('app.relativeDates')}</option>
				</select>
			</label>
		</div>
	</fieldset>

	<fieldset class="section">
		<legend class="settings-title">
			<IconTable
				class="line-icon"
				aria-hidden="true"
			/>
			{t('common.tables')}
		</legend>
		<label
			class="field small-label"
			{@attach tooltip(() => t('app.headingsTitle'))}
		>
			{t('app.headings')}
			<select
				bind:value={settings.keys}
				class="form-control"
			>
				<option value="labels">{t('app.headingsLabels')}</option>
				<option value="names">{t('common.propertyNames')}</option>
			</select>
		</label>
		<label
			class="field small-label"
			{@attach tooltip(() => t('settings.missingWordsTitle'))}
		>
			{t('settings.missingWords')}
			<input
				type="text"
				bind:value={settings.missingText}
				class="form-control"
				spellcheck="false"
				autocomplete="off"
			/>
		</label>
		<!-- Paging: how many items a page holds, then where its controls go, on one line. -->
		<div class="pair">
			<label
				class="field small-label"
				{@attach tooltip(() => t('settings.pageSizeTitle'))}
			>
				{t('common.itemsPerPage')}
				<select
					bind:value={settings.pageSize}
					class="form-control"
				>
					{#each PAGE_SIZE_CHOICES as size (size)}<option value={size}>
							{size === 'auto' ? t('common.automatic') : size}
						</option>{/each}
				</select>
			</label>
			<label
				class="field small-label"
				{@attach tooltip(() => t('settings.pagerTitle'))}
			>
				{t('settings.pager')}
				<select
					bind:value={settings.pager}
					class="form-control"
				>
					<option value="both">{t('settings.pagerBoth')}</option>
					<option value="top">{t('settings.pagerTop')}</option>
					<option value="bottom">{t('settings.pagerBottom')}</option>
					<option value="none">{t('settings.pagerNone')}</option>
				</select>
			</label>
		</div>
		<label
			class="field small-label"
			{@attach tooltip(() => t('settings.sampleSizeTitle'))}
		>
			{t('settings.sampleSize')}
			<select
				bind:value={settings.sampleSize}
				class="form-control"
			>
				{#each SAMPLE_SIZE_CHOICES as size (size)}<option value={size}>
						{formatCount(Number(size), settings.language)}
					</option>{/each}
			</select>
		</label>
	</fieldset>

	{#if savesView || exportsFonts}
		<fieldset class="section">
			<legend class="settings-title">
				<IconSave
					class="line-icon"
					aria-hidden="true"
				/>
				{t('settings.sectionSaving')}
			</legend>
			{#if savesView}
				<label
					class="check-label check"
					{@attach tooltip(() => t('app.saveViewSettingTitle'))}
				>
					<input
						type="checkbox"
						bind:checked={settings.savesView}
						class="checkbox"
					/>
					{t('app.saveViewSetting')}
				</label>
			{/if}
			{#if exportsFonts}
				<label
					class="check-label check"
					{@attach tooltip(() => t('settings.exportSystemFontsTitle'))}
				>
					<input
						type="checkbox"
						bind:checked={settings.exportSystemFonts}
						class="checkbox"
					/>
					{t('settings.exportSystemFonts')}
				</label>
			{/if}
		</fieldset>
	{/if}

	{#if offered('webMedia')}
		<fieldset class="section">
			<legend class="settings-title">
				<IconShield
					class="line-icon"
					aria-hidden="true"
				/>
				{t('settings.sectionPrivacy')}
			</legend>
			<label
				class="check-label check"
				{@attach tooltip(
					() => `${t('webMedia.privacy')} ${t('webMedia.settingTitle')}`
				)}
			>
				<input
					type="checkbox"
					bind:checked={settings.webMediaOn}
					class="checkbox"
				/>
				{t('webMedia.setting')}
			</label>
			{#if !settings.webMediaOn && settings.webMediaSites.length}
				<div class="field allowed-sites">
					<span>{t('webMedia.sitesTitle')}</span>
					<ul>
						{#each settings.webMediaSites as site (site)}
							<li>
								<code>{site}</code>
								<button
									class="icon-button"
									aria-label={t('webMedia.removeSite', { site })}
									{@attach tooltip(() => t('webMedia.removeSite', { site }))}
									onclick={() =>
										(settings.webMediaSites = settings.webMediaSites.filter(
											(s) => s !== site
										))}
								>
									<IconX aria-hidden="true" />
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</fieldset>
	{/if}
	{@render hostSettings?.()}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.settings-fields {
			container-type: inline-size;
			display: flex;
			flex-direction: column;
			gap: 1.25rem;
		}
		/* The host's own sections (hostSettings) take the same look. */
		.settings-fields :global(.section) {
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
			min-width: 0;
			margin: 0;
			padding: 0;
			border: 0;
		}
		/* A line between sections, with more room on both its sides than between fields. */
		.settings-fields :global(.section + .section) {
			padding-top: 1rem;
			border-top: 1px solid var(--color-line);
		}
		/* Floated, a legend is laid out as the section's first item, under the line rather than in it. */
		.settings-fields :global(legend.settings-title) {
			float: left;
			width: 100%;
			padding: 0;
		}
		.settings-fields :global(.field) {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			color: var(--color-ink-soft);
			& :global(select) {
				font-weight: 400;
				color: var(--color-ink);
			}
		}
		.format {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.25rem;
			min-width: 0;
			font-weight: 400;
			color: var(--color-ink);
			text-align: start;
			& :global(.chevron) {
				flex: none;
				width: 1rem;
				height: 1rem;
				transition: rotate 0.15s;
			}
			&[aria-expanded='true'] :global(.chevron) {
				rotate: 180deg;
			}
		}
		.format-name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		/* Two related picks side by side, each half, where there is room for both (a settings page), one above
		   the other where there isn't (VS Code's popup). One alone takes the line. */
		.pair {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
			gap: 0.75rem;
			&:empty {
				display: none;
			}
		}
		/* Picks with long words, a font's names: on a phone, one above the other. */
		.pair.wide {
			grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		}
		.check {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.allowed-sites {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			& ul {
				display: flex;
				flex-direction: column;
				gap: 0.125rem;
				margin: 0;
				padding: 0;
				list-style: none;
			}
			& li {
				display: flex;
				align-items: center;
				justify-content: space-between;
				gap: 0.5rem;
				min-width: 0;
			}
			& code {
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
				color: var(--color-ink);
			}
		}
	}
</style>
