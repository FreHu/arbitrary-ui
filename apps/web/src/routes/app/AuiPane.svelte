<script lang="ts">
	/**
	 * Shows the aui file's tab: the options editor and, when asked for, the reference for the option under the
	 * cursor, beside the options where the pane is wide and under them where it isn't.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { load, save } from '@arbitrary-ui/core/input/storage';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import CodeEditor from '#web/editor/CodeEditor.svelte';
	import type { PageHelp } from '#web/editor/codemirror.ts';
	import { AUI_URI } from '#web/editor/uris.ts';
	import EditorIntro from './EditorIntro.svelte';
	import type { Starter } from './editor-starters.ts';
	import OptionReference from './OptionReference.svelte';

	let {
		text = $bindable(),
		editor = $bindable(),
		label,
		dark,
		measureKey,
		reference,
		format,
		theme,
		dragging = $bindable(false),
		suggest,
		starters
	}: {
		/** Holds the aui file's text. */
		text: string;
		/** Holds the editor, for the tab's Reformat button. */
		editor?: CodeEditor;
		/** Names the editor: the aui file. */
		label?: string;
		dark: boolean;
		measureKey: string;
		/** Shows the reference beside the options. */
		reference: boolean;
		format: FormatOptions;
		theme: string;
		dragging?: boolean;
		/** Offers the data's keys and values as the options are typed. */
		suggest?: PageHelp['suggest'];
		/** Offers first options naming the data's own fields, over the empty tab. */
		starters: () => Starter[];
	} = $props();

	const KEY = 'arbitrary-ui:reference-share';
	/** Sets the share below which neither the options nor the reference gets smaller, in %. */
	const MIN = 15;
	/** Holds where the cursor rests in the options, for the reference. */
	let cursor = $state<number>();
	/** Holds the reference's share of the tab, in percent. */
	let share = $state(
		Math.min(100 - MIN, Math.max(MIN, Number(load(KEY)) || 40))
	);
	$effect(() => save(KEY, String(Math.round(share))));
	let split = $state<HTMLElement>();
	let width = $state(0);
	const stacked = $derived(width > 0 && width < 640);

	/** Gives where the pointer is, as the reference's share of the tab. */
	function shareAt(e: PointerEvent) {
		const r = split!.getBoundingClientRect();
		return stacked
			? ((r.bottom - e.clientY) / r.height) * 100
			: ((r.right - e.clientX) / r.width) * 100;
	}
</script>

<div
	bind:this={split}
	bind:clientWidth={width}
	class={['aui-split', { referenced: reference, stacked }]}
	style:--reference="{share}%"
>
	<div class="aui-editor">
		<CodeEditor
			bind:this={editor}
			share="aui"
			bind:value={text}
			{label}
			{dark}
			{measureKey}
			uri={AUI_URI}
			oncursor={(offset) => (cursor = offset)}
			{suggest}
		/>
		{#if !text.trim()}
			<EditorIntro
				title={t('app.auiIntroTitle')}
				about={t('app.auiIntro')}
				starters={starters()}
				onpick={(picked) => {
					text = picked;
					editor?.select(picked.length, picked.length);
				}}
			/>
		{/if}
	</div>
	{#if reference}
		<Splitter
			bind:value={share}
			bind:dragging
			across={stacked}
			min={MIN}
			max={100 - MIN}
			reset={40}
			step={2}
			at={shareAt}
			label={t('app.resizeReference')}
			title={t('app.resizeSplitTitle')}
		/>
		<OptionReference
			{text}
			offset={cursor}
			{format}
			{theme}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.aui-split {
			display: grid;
			grid-template-rows: 100%;
			height: 100%;
			&.referenced {
				grid-template-columns: minmax(0, 1fr) auto minmax(0, var(--reference));
			}
			&.referenced.stacked {
				grid-template-rows: minmax(0, 1fr) auto minmax(0, var(--reference));
				grid-template-columns: minmax(0, 1fr);
			}
		}
		.aui-editor {
			position: relative;
			min-width: 0;
			min-height: 0;
		}
	}
</style>
