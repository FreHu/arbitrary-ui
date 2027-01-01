<script lang="ts">
	import type { ViewStatus } from '../document/view-status.svelte.ts';
	import type { ExportAs } from '../export/export-as';
	import {
		exportChoicesOf,
		exportDocument,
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
	const asker = new FileAsker();
	const doc = $derived(status.toExport);
	const choices = $derived(doc && exportChoicesOf(doc));

	/** Finds the viewer, whose theme the messages take: in a shadow root the page's body has no styles of ours. */
	const near = () => (box ? rootOf(box).querySelector('.au-root') : undefined);

	async function run(as: FileExport, d: DocumentToExport) {
		if (refusesExport(d, near())) return;
		busy = true;
		try {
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
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.export-tool {
			display: contents;
		}
	}
</style>
