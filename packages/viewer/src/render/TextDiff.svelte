<script lang="ts">
	/**
	 * Shows two texts side by side, line by line: lines only the first has tinted as removed, only the
	 * second as added, a line changed on both sides paired with its new one and the words that
	 * changed marked. Each side colored as its language, numbered as its file. Long runs of lines both
	 * have fold away around the changes, a click away.
	 */
	import { foldsOf, textDiff } from '@arbitrary-ui/core/infer/text-diff';
	import { syntaxHtml } from '@arbitrary-ui/core/infer/values/syntax';
	import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { countFormatter } from './context';

	let {
		before,
		after,
		language
	}: {
		/** Holds the first text and its name: its file's key. */
		before: [string, string];
		after: [string, string];
		/** Names the language both are colored as: `md`; plain text otherwise. */
		language?: string;
	} = $props();

	const fmtCount = countFormatter();
	const diff = $derived(textDiff(before[1], after[1]));

	/** Renders a side colored, its changed words marked, and splits it into its lines' HTML. */
	function linesOf(
		text: string,
		words: { start: number; end: number }[]
	): string[] {
		const html =
			syntaxHtml(text, language ?? 'plain', {
				overlays: words.map((w) => ({ ...w, class: 'au-diff-word' }))
			})
			?? syntaxHtml(text, 'plain', {
				overlays: words.map((w) => ({ ...w, class: 'au-diff-word' }))
			})
			?? escapeHtml(text);
		return html.split('\n');
	}
	const left = $derived(diff ? linesOf(before[1], diff.left.words) : []);
	const right = $derived(diff ? linesOf(after[1], diff.right.words) : []);

	/** Holds the folds the reader opened, by the row they start at. */
	const opened = new SvelteSet<number>();
	const folds = $derived(
		diff
			? new Map(foldsOf(diff.rows).map((f) => [f.from, f.count]))
			: new Map<number, number>()
	);
	/** Lists what shows, in order: a row by its index, or a fold of unchanged rows still shut. */
	const shown = $derived.by(() => {
		const out: ({ row: number } | { fold: number; count: number })[] = [];
		const rows = diff?.rows ?? [];
		for (let i = 0; i < rows.length; i++) {
			const count = folds.get(i);
			if (count !== undefined && !opened.has(i)) {
				out.push({ fold: i, count });
				i += count - 1;
			} else out.push({ row: i });
		}
		return out;
	});
	const same = $derived(diff && diff.added === 0 && diff.removed === 0);
</script>

<div class="au-text-diff">
	{#if !diff}
		<p class="note">{t('compare.textsTooDifferent')}</p>
	{:else}
		<div class="head">
			<span class="name">{before[0]}</span>
			<span class="counts">
				{#if same}
					{t('compare.textsSame')}
				{:else}
					<span class="removed-count">
						{t('compare.linesRemoved', {
							count: diff.removed,
							n: fmtCount(diff.removed)
						})}
					</span>
					<span class="added-count">
						{t('compare.linesAdded', {
							count: diff.added,
							n: fmtCount(diff.added)
						})}
					</span>
				{/if}
			</span>
			<span class="name">{after[0]}</span>
		</div>
		<div class="rows">
			{#each shown as item (('row' in item ? 'r' : 'f') + ('row' in item ? item.row : item.fold))}
				{#if 'fold' in item}
					<button
						class="fold"
						onclick={() => opened.add(item.fold)}
					>
						{t('compare.unchangedLines', {
							count: item.count,
							n: fmtCount(item.count)
						})}
					</button>
				{:else}
					{const row = $derived(diff.rows[item.row])}
					<span class="num">{row.left === undefined ? '' : row.left + 1}</span>
					<!-- eslint-disable svelte/no-at-html-tags -- syntaxHtml's output: the text escaped, spans of ours around it -->
					<span
						class="line {row.kind}"
						class:blank={row.left === undefined}
					>
						{#if row.left !== undefined}{@html left[row.left]}{/if}
					</span>
					<span class="num">
						{row.right === undefined ? '' : row.right + 1}
					</span>
					<span
						class="line {row.kind}"
						class:blank={row.right === undefined}
					>
						{#if row.right !== undefined}{@html right[row.right]}{/if}
					</span>
					<!-- eslint-enable svelte/no-at-html-tags -->
				{/if}
			{/each}
		</div>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-text-diff {
			display: flex;
			flex-direction: column;
			min-width: 0;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			overflow: hidden;
		}
		.head {
			display: grid;
			grid-template-columns: 1fr auto 1fr;
			gap: 1rem;
			align-items: baseline;
			padding: 0.5rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-weight: 600;
			&:last-child {
				text-align: right;
			}
		}
		.counts {
			display: flex;
			gap: 0.75rem;
			color: var(--color-muted);
			font-size: var(--text-xs);
		}
		.removed-count {
			color: var(--color-removed);
		}
		.added-count {
			color: var(--color-added);
		}
		/* Two texts side by side, each line beside its number: a long line wraps rather than scrolls. */
		.rows {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 1fr);
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.num {
			padding-inline: 0.75rem 0.5rem;
			text-align: right;
			color: var(--color-faint);
			user-select: none;
		}
		.line {
			padding-inline-end: 0.75rem;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
			&.removed,
			&.changed:nth-child(4n + 2) {
				background-color: color-mix(
					in oklab,
					var(--color-removed) 12%,
					transparent
				);
			}
			&.added,
			&.changed:nth-child(4n) {
				background-color: color-mix(
					in oklab,
					var(--color-added) 12%,
					transparent
				);
			}
			&.blank {
				background-color: var(--color-tint);
			}
		}
		.line.changed:nth-child(4n + 2) :global(.au-diff-word) {
			border-radius: 2px;
			background-color: color-mix(
				in oklab,
				var(--color-removed) 30%,
				transparent
			);
		}
		.line.changed:nth-child(4n) :global(.au-diff-word) {
			border-radius: 2px;
			background-color: color-mix(
				in oklab,
				var(--color-added) 30%,
				transparent
			);
		}
		.fold {
			grid-column: 1 / -1;
			padding: 0.25rem 0.75rem;
			border-block: 1px solid var(--color-line);
			background-color: var(--color-tint);
			color: var(--color-muted);
			font-family: var(--font-sans);
			text-align: left;
			&:hover {
				color: var(--color-ink);
			}
		}
		.note {
			padding: 0.75rem;
			color: var(--color-muted);
		}
	}
</style>
