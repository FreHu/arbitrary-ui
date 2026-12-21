<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { DisplaySettings, HostSetting } from '../settings.svelte';
	import DisplaySettingsFields from './DisplaySettingsFields.svelte';
	import { below, floating } from './floating';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Offers the button that opens the reader's display settings in a popup, for hosts without room
	 * for a page of them (the extension's panels). The fields are DisplaySettingsFields', which a
	 * host's settings page shows too.
	 */
	let {
		settings,
		addedLanguages = [],
		savesView = false,
		omit = [],
		hostSettings,
		class: buttonClass = ''
	}: {
		/** Adds sections of the host's own, after the viewer's: what only it does. */
		hostSettings?: Snippet;
		/**
		 * Lists settings the host keeps in a place of its own, not offered here: VS Code's color theme,
		 * fonts, display language and settings.
		 */
		omit?: readonly HostSetting[];
		settings: DisplaySettings;
		/** Lists languages the host has beyond the bundled ones (the reader's own `xx.ui.json` files). */
		addedLanguages?: string[];
		/** The host writes table changes into options, so it offers to do so at once. */
		savesView?: boolean;
		/** Sets the button's classes, to match the host's other buttons. */
		class?: string;
	} = $props();

	/** Holds where the popup opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();
</script>

<button
	bind:this={button}
	class={['toggle', buttonClass]}
	aria-expanded={at !== undefined}
	{@attach tooltip(() => t('app.displaySettings'))}
	onclick={() => (at = at ? undefined : below(button!))}
>
	<IconSlidersHorizontal
		class="icon"
		aria-hidden="true"
	/>
	<span class="sr-only">{t('app.displaySettings')}</span>
</button>
{#if at}
	<div
		{@attach floating(() => ({
			...at!,
			anchor: button,
			onclose: () => (at = undefined),
			focus: 'select'
		}))}
		class="popup settings"
		role="dialog"
		aria-label={t('app.displaySettings')}
		tabindex="-1"
	>
		<DisplaySettingsFields
			{settings}
			{addedLanguages}
			{savesView}
			{omit}
			{hostSettings}
		/>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.toggle {
			display: inline-flex;
			align-items: center;
		}
		.toggle :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.settings {
			width: 16rem;
			padding: 0.75rem;
		}
	}
</style>
