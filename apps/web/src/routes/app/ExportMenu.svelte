<!-- Shows Export and the ways to export beside it: the button does the way picked last, where this document allows it, else exports the page. -->
<script
	lang="ts"
	module
>
	export const EXPORT_AS = [
		'page',
		'pdf',
		'files',
		'fields',
		'schema'
	] as const;
	export type ExportAs = (typeof EXPORT_AS)[number];
</script>

<script lang="ts">
	import IconDownload from '~icons/lucide/download';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { load, oneOf, save } from '@arbitrary-ui/core/input/storage';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import ExportChoices from './ExportChoices.svelte';

	let {
		can,
		disabled,
		onexport
	}: {
		/** Says whether this document can be exported so: the ways every document can aren't named. */
		can: Record<'fields' | 'schema', boolean>;
		disabled: boolean;
		onexport: (as: ExportAs) => void;
	} = $props();

	const KEY = 'arbitrary-ui:export-as';
	/** Holds what Export does: the choice made last time. */
	let picked = $state<ExportAs>(oneOf<ExportAs>(load(KEY), EXPORT_AS, 'page'));
	$effect(() => save(KEY, picked));

	const allowed = $derived<Record<ExportAs, boolean>>({
		page: true,
		pdf: true,
		files: true,
		...can
	});
	/** Picks the choice made last time, unless this document can't be exported so: then the page. */
	const next = $derived<ExportAs>(allowed[picked] ? picked : 'page');
	/** Describes each choice as the menu lists it, and as the Export button reads once it's picked. */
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
			hint: t('app.exportAsFilesHint'),
			button: t('app.exportFiles'),
			title: t('app.exportAsFilesHint')
		},
		fields: {
			label: t('app.exportAsFields'),
			hint: t('app.exportAsFieldsHint'),
			button: t('app.exportFields'),
			title: t('app.exportAsFieldsHint')
		},
		schema: {
			label: t('app.exportAsSchema'),
			hint: t('app.exportAsSchemaHint'),
			button: t('app.exportSchema'),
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
		use:tooltip={choices[next].title}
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
