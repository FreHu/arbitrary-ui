<!-- Export button and format menu. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import IconDownload from '~icons/lucide/download';
	import {
		EXPORT_AS,
		exportAllowed,
		exportNext,
		type ExportAs
	} from '../export/export-as.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { oneOf } from '@arbitrary-ui/core/input/storage';
	import type { SettingsStore } from '../settings.svelte.ts';
	import { tooltip } from './tooltip.svelte.ts';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import ContextMenu from './ContextMenu.svelte';
	import { belowEnd } from './floating';

	let {
		can,
		hints = {},
		disabled,
		offers = EXPORT_AS,
		store,
		compact = false,
		class: buttonClass = 'form-control header-button reach',
		onexport
	}: {
		/** Lists the ways this host offers, as the menu orders them. */
		offers?: readonly ExportAs[];
		/** Remembers the choice made last, where the host keeps its settings. */
		store: SettingsStore;
		/** Shows the button as its icon alone, at any width. */
		compact?: boolean;
		/** Sets the buttons' classes, to match the host's other buttons. */
		class?: string;
		/** Says whether this document can be exported so: the ways every document can aren't named. */
		can: Record<'files' | 'fields' | 'schema', boolean>;
		/** Holds what to say under a choice for this document: why it is off, what it writes instead. */
		hints?: Partial<Record<ExportAs, string>>;
		disabled: boolean;
		onexport: (as: ExportAs) => void;
	} = $props();

	const KEY = 'arbitrary-ui:export-as';
	/** Holds what Export does: the choice made last time. */
	let picked = $state<ExportAs>(
		untrack(() => oneOf<ExportAs>(store.load(KEY), offers, 'page'))
	);
	$effect(() => store.save(KEY, picked));

	const allowed = $derived(exportAllowed(can));
	const next = $derived(exportNext(picked, allowed));
	/** Describes each choice as listed in the menu, and as shown on the Export button once it's picked. */
	const choices = $derived({
		page: {
			label: t('app.exportAsPage'),
			hint: t('app.exportAsPageHint'),
			button: t('app.exportPage'),
			title: t('app.exportPageTitle')
		},
		pdf: {
			label: t('app.exportAsPdf'),
			hint: t('app.exportAsPdfHint'),
			button: t('app.exportPdf'),
			title: t('app.exportAsPdfHint')
		},
		files: {
			label: t('app.exportAsFiles'),
			hint: hints.files ?? t('app.exportAsFilesHint'),
			button: t('app.exportFiles'),
			title: hints.files ?? t('app.exportAsFilesHint')
		},
		fields: {
			label: t('app.exportAsFields'),
			hint: hints.fields ?? t('app.exportAsFieldsHint'),
			button: t('app.data'),
			title: hints.fields ?? t('app.exportAsFieldsHint')
		},
		schema: {
			label: t('app.exportAsSchema'),
			hint: t('app.exportAsSchemaHint'),
			button: t('common.schema'),
			title: t('app.exportAsSchemaHint')
		}
	} satisfies Record<ExportAs, Record<string, string>>);

	function exportAs(as: ExportAs) {
		picked = as;
		onexport(as);
	}

	/** Holds where the menu opens; undefined while it's closed. */
	let at = $state<ReturnType<typeof belowEnd>>();
	let arrow = $state<HTMLButtonElement>();
</script>

<span class={['split-button', { compact }]}>
	<button
		id="export"
		aria-label={choices[next].button}
		onclick={() => exportAs(next)}
		{disabled}
		class="{buttonClass} export-now"
		{@attach tooltip(() => choices[next].title)}
	>
		<IconDownload
			class="header-icon"
			aria-hidden="true"
		/>
		<span class="export-label">
			{choices[next].button}
		</span>
	</button>
	<button
		bind:this={arrow}
		{disabled}
		class={buttonClass}
		aria-label={t('app.exportChoices')}
		aria-haspopup="menu"
		aria-expanded={at !== undefined}
		{@attach tooltip(() => t('app.exportChoices'))}
		onclick={() => (at = at ? undefined : belowEnd(arrow!))}
	>
		<IconChevronDown aria-hidden="true" />
	</button>
</span>
{#if at}
	<ContextMenu
		{...at}
		anchor={arrow}
		label={t('app.exportChoices')}
		items={offers.map((as) => ({
			label: choices[as].label,
			description: choices[as].hint,
			radio: true,
			checked: as === next,
			disabled: !allowed[as],
			onclick: () => exportAs(as)
		}))}
		onclose={() => (at = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.export-now {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
		}
		.export-label {
			@media (width < 48rem) {
				display: none;
			}
			.compact & {
				display: none;
			}
		}
	}
</style>
