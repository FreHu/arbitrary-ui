<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
	import { syntaxHtml } from '@arbitrary-ui/core/infer/values/highlight';
	import { compactJson } from '@arbitrary-ui/core/infer/json';
	import { sourceOf } from '@arbitrary-ui/core/infer/locate';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from './clipboard';
	import { codeBlockTools } from './markdown/code-blocks';
	import CodeBlockTools from './markdown/CodeBlockTools.svelte';
	import { settings } from './context';
	import { decodedToggles } from './markdown/decoded';
	import { markHiddenHtml, markTips } from './hidden-marks';
	import { BUTTON } from './table/table-view';
	import TableModes from './table/TableModes.svelte';
	import { toolbarNote } from './toolbar-note.svelte';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows a value as code, colored, in the frame markdown's code blocks have: as written in the file
	 * (`view: "code"`), or written out as JSON (`view: "json"`, and `code` without the text: a
	 * masked or selected document, a host that has none). A table shown as code gets the table's
	 * toolbar above it, its way back to rows or cards; other code keeps a code block's corner buttons.
	 */
	let {
		value,
		path,
		asWritten = false,
		ontable
	}: {
		value: unknown;
		path: Path;
		/** Uses the file's own text where it has the value; otherwise JSON. */
		asWritten?: boolean;
		/** Shows it as a table again, as cards (`true`) or rows; unset, no button offers it. */
		ontable?: (cards: boolean) => void;
	} = $props();

	const s = settings();
	const written = $derived(
		asWritten && s.text ? sourceOf(s.text.text, path, s.text.format) : undefined
	);
	const code = $derived(
		written || {
			text: compactJson(value),
			language: 'json',
			line: undefined
		}
	);
	// The file's own lines are numbered as the file numbers them; JSON written out here has no file.
	const html = $derived(
		markHiddenHtml(
			syntaxHtml(
				code.text,
				code.language,
				code.line === undefined ? {} : { lineNumbers: { start: code.line } }
			) ?? escapeHtml(code.text)
		)
	);
	/** Holds what fills the window from the toolbar: the toolbar and the code. */
	let block = $state<HTMLElement>();
	let pre = $state<HTMLElement>();
	/** Holds a note the block around offers the toolbar (see toolbar-note), as the table's had it. */
	const note = toolbarNote();
</script>

{#snippet source()}
	<!-- eslint-disable svelte/no-at-html-tags -- syntaxHtml's output: the text escaped, spans of ours around it -->
	<!-- Focusable: past its height it scrolls, and the keyboard scrolls it once it has the focus. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<pre
		bind:this={pre}
		tabindex="0"
		class={['code-block', 'source', code.language === 'json' && 'au-json']}
		{@attach (node) => {
			void html;
			return decodedToggles(node);
		}}
		{@attach (node) => {
			void html;
			return markTips(node);
		}}>{@html html}</pre>
	<!-- eslint-enable svelte/no-at-html-tags -->
{/snippet}

{#snippet copyButton(cls: string)}
	<button
		class={cls}
		onclick={(e) => {
			copyText(code.text, e.currentTarget);
		}}
	>
		{t('common.copy')}
	</button>
{/snippet}

{#if ontable}
	<div
		bind:this={block}
		class="au-code-view code-view"
	>
		<div class="au-table-toolbar code-toolbar">
			<TableModes
				mode="code"
				withCode
				onmode={(m) => ontable(m === 'cards')}
			/>
			{@render copyButton(BUTTON)}
			{#if block && pre}
				<CodeBlockTools
					frame={block}
					{pre}
					toolbar
				/>
			{/if}
			{#if !written}
				<!-- Says the code isn't the file's text: Parquet's items, or items picked out of the file. -->
				<span
					class="toolbar-note"
					{@attach tooltip(() => t('table.codeAsJsonTitle'))}
				>
					{t('table.codeAsJson')}
				</span>
			{/if}
			{#if note?.text}<span
					class="toolbar-note"
					{@attach note.shown}
				>
					{note.text}
				</span>{/if}
		</div>
		<div class="code-frame">{@render source()}</div>
	</div>
{:else}
	<div
		class="au-code-view code-frame"
		{@attach codeBlockTools}
	>
		{@render source()}
		<div class="code-tools">{@render copyButton('code-tool')}</div>
	</div>
{/if}

<style>
	pre {
		max-height: 32rem;
	}
	/* As a table's block: its toolbar, then the code. */
	.code-view {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.5rem;
	}
	.code-toolbar {
		display: flex;
		min-height: 1.75rem;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		@media print {
			display: none;
		}
	}
	/* Filling the window, the code takes the height under the toolbar. */
	:global(.au-maximized) > .code-view {
		min-height: 100%;
		& > .code-frame {
			display: flex;
			flex-grow: 1;
			flex-direction: column;
		}
		& pre {
			max-height: none;
			flex-grow: 1;
		}
	}
</style>
