<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { hintAt, settings } from './context';
	import Markdown from './Markdown.svelte';
	import { tooltip } from './tooltip';
	import Value from './Value.svelte';

	/**
	 * Renders a markdown file's fenced block of data (```json, ```csv) as the data it holds, the way its
	 * tables render: a JSON object as fields, a CSV as rows to sort and filter. A switch shows the block
	 * as written instead, as code: docs use such blocks to show syntax.
	 */
	let {
		block,
		path
	}: { block: Extract<MarkdownBlock, { kind: 'data' }>; path: Path } = $props();

	const s = settings();
	/** Keeps a CSV a table at any size, one row included, as a markdown table stays one; a hint's `view` still wins. */
	const hint = $derived.by(() => {
		const given = hintAt(s, path);
		if (!block.table || (given?.view && given.view !== 'auto')) return given;
		return { ...given, view: 'table' as const };
	});

	let written = $state(false);
	/** Rewrites the block as fenced markdown, its fence longer than any run of backticks inside it. */
	const fenced = $derived.by(() => {
		const longest = Math.max(
			0,
			...(block.code.match(/`+/g) ?? []).map((run) => run.length)
		);
		const fence = '`'.repeat(Math.max(3, longest + 1));
		return `${fence}${block.fence}\n${block.code}\n${fence}`;
	});
</script>

<div class="au-markdown-data data">
	<div class="bar">
		{#if block.decoded && !written}
			<span class="decoded">
				{t('value.markdownDataDecoded', { lang: block.lang })}
			</span>
		{/if}
		<button
			class="tool-button compact"
			class:on={written}
			aria-pressed={written}
			use:tooltip={t('value.markdownDataWrittenTitle')}
			onclick={() => (written = !written)}
		>
			{t('value.markdownDataWritten')}
		</button>
	</div>
	{#if written}
		<Markdown text={fenced} />
	{:else}
		<Value
			value={block.value}
			{path}
			{hint}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.data {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.5rem;
		}
		/* The switch at the end of its line, a note on what was decoded before it. */
		.bar {
			display: flex;
			align-items: center;
			justify-content: flex-end;
			gap: 0.75rem;
		}
		.decoded {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
