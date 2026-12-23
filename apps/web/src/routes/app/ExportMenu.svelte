<!-- Export button and format menu. -->
<script lang="ts">
	import IconDownload from '~icons/lucide/download';
	import {
		EXPORT_AS,
		exportAllowed,
		exportNext,
		type ExportAs
	} from './export-as.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { load, oneOf, save } from '@arbitrary-ui/core/input/storage';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import ExportChoices from './ExportChoices.svelte';

	let {
		can,
		hints = {},
		disabled,
		onexport
	}: {
		/** Says whether this document can be exported so: the ways every document can aren't named. */
		can: Record<'files' | 'fields' | 'schema', boolean>;
		/** Holds what to say under a choice for this document: why it is off, what it writes instead. */
		hints?: Partial<Record<ExportAs, string>>;
		disabled: boolean;
		onexport: (as: ExportAs) => void;
	} = $props();

	const KEY = 'arbitrary-ui:export-as';
	/** Holds what Export does: the choice made last time. */
	let picked = $state<ExportAs>(oneOf<ExportAs>(load(KEY), EXPORT_AS, 'page'));
	$effect(() => save(KEY, picked));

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
</script>

<div class="export">
	<button
		id="export"
		onclick={() => exportAs(next)}
		{disabled}
		class="form-control header-button export-now"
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
	<ExportChoices
		choices={EXPORT_AS.map((as) => ({
			id: as,
			label: choices[as].label,
			hint: choices[as].hint,
			disabled: !allowed[as]
		}))}
		value={next}
		onchoose={exportAs}
		label={t('app.exportChoices')}
		id="export-as"
		{disabled}
		class="form-control header-button export-more"
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.export {
			display: flex;
		}
		.export-now {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			border-top-right-radius: 0;
			border-bottom-right-radius: 0;
		}
		.export-label {
			@media (width < 48rem) {
				position: absolute;
				width: 1px;
				height: 1px;
				padding: 0;
				margin: -1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
				border-width: 0;
			}
		}
		.export :global(.export-more) {
			display: inline-flex;
			align-items: center;
			margin-left: -1px;
			border-top-left-radius: 0;
			border-bottom-left-radius: 0;
		}
	}
</style>
