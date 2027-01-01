<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { ViewStatus } from '../document/view-status.svelte.ts';
	import type { ExportAs } from '../export/export-as';
	import {
		exportChoicesOf,
		exportDocument,
		partQuestion,
		refusesExport,
		sayNotes,
		type DocumentToExport,
		type FileExport
	} from '../export/export-document';
	import ExportFilesDialog from '../export/ExportFilesDialog.svelte';
	import { FileAsker } from '../export/linked-choice.svelte.ts';
	import ExportMenu from '../render/ExportMenu.svelte';
	import { keepingFocus } from '../render/active-element';
	import { inBackground } from '../render/in-background';
	import QuestionDialog from '../render/QuestionDialog.svelte';
	import { rootOf } from '../render/shadow';
	import type { SettingsStore } from '../settings.svelte.ts';
	import type { ToolbarExports } from './toolbar';

	/**
	 * Offers Export on the preview page's toolbar: the page, the data with the added columns, and the zip.
	 * It exports what the viewer shows (`status.toExport`), as it is when the export starts.
	 */
	let {
		status,
		exports,
		kept,
		compact,
		class: buttonClass
	}: {
		status: ViewStatus;
		exports: ToolbarExports;
		/** Remembers the choice made last. */
		kept: SettingsStore;
		/** Shows the button as its icon alone. */
		compact: boolean;
		class: string;
	} = $props();

	const OFFERS: FileExport[] = ['page', 'fields', 'files'];

	let box = $state<HTMLElement>();
	/** An export is running, its save dialog open among it: the button waits for it. */
	let busy = $state(false);
	/** Holds the question whether to export only part of a file. */
	let asked = $state.raw<
		ReturnType<typeof partQuestion> & { answer: (yes: boolean) => void }
	>();
	const asker = new FileAsker();
	const doc = $derived(status.toExport);
	const choices = $derived(doc && exportChoicesOf(doc));

	/** Finds the viewer, whose theme the messages take: in a shadow root the page's body has no styles of ours. */
	const near = () => (box ? rootOf(box).querySelector('.au-root') : undefined);

	const ask = (question: ReturnType<typeof partQuestion>) =>
		new Promise<boolean>((resolve) => {
			asked = {
				...question,
				answer(yes) {
					asked = undefined;
					resolve(yes);
				}
			};
		});

	async function run(as: FileExport, d: DocumentToExport) {
		if (refusesExport(d, near())) return;
		busy = true;
		try {
			// Not where another document, or another read of this one, shows by the time it is answered.
			if (
				d.part
				&& as === 'page'
				&& (!(await ask(partQuestion(d.part)))
					|| status.toExport?.work.value !== d.work.value)
			)
				return;
			const { saved, notes } = await exportDocument(
				as,
				{ ...d, folder: exports.folder },
				exports,
				asker
			);
			if (saved === 'saved' || saved === 'requested') sayNotes(notes, near());
		} finally {
			busy = false;
		}
	}

	function onexport(as: ExportAs) {
		const d = doc;
		if (d)
			inBackground(
				keepingFocus(() => run(as as FileExport, d)),
				near()
			);
	}
</script>

<div
	class="export-tool"
	bind:this={box}
>
	<ExportMenu
		offers={OFFERS}
		can={{
			files: false,
			fields: false,
			...choices?.can,
			schema: false
		}}
		hints={choices?.hints}
		disabled={!doc || busy}
		store={kept}
		{compact}
		class={buttonClass}
		{onexport}
	/>
	<ExportFilesDialog {asker} />
	{#if asked}
		<QuestionDialog
			title={asked.title}
			body={asked.body}
			no={t('common.cancel')}
			onanswer={asked.answer}
		>
			{#snippet yes(answer)}
				<button
					class="primary-button"
					onclick={answer}
				>
					{asked?.yes}
				</button>
			{/snippet}
		</QuestionDialog>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.export-tool {
			display: contents;
		}
	}
</style>
