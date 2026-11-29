<script lang="ts">
	// Shows what an AI changes to turn a bar chart into a pie: an aui file before and after, side by
	// side as a diff tool shows them, one line changed and one word in it marked.

	/** Holds a line of the file: its text, cut where the changed word sits when it is the changed one. */
	type Line = string | { before: string; word: string; after: string };

	const lines = (chart: string): Line[] => [
		'{',
		'  "$": {',
		'    "groupBy": "region",',
		{ before: '    "chart": "', word: chart, after: '",' },
		'    "measure": "revenue"',
		'  },',
		'  "$[].revenue": {',
		'    "format": "money",',
		'    "currency": "EUR",',
		'    "aggregate": "sum"',
		'  }',
		'}'
	];

	const SIDES = [
		{ label: 'Before', kind: 'removed', lines: lines('bars') },
		{ label: 'After', kind: 'added', lines: lines('pie') }
	] as const;
</script>

<figure class="diff">
	<figcaption class="file">sales.aui.json</figcaption>
	<div class="sides">
		{#each SIDES as side (side.label)}
			<div
				class="side"
				aria-label={side.label}
			>
				{#each side.lines as line, i (i)}
					{@const changed = typeof line !== 'string'}
					<!-- The line's text goes in as written: the line keeps its spaces (white-space: pre). -->
					<!-- prettier-ignore -->
					<div class="line" class:removed={changed && side.kind === 'removed'} class:added={changed && side.kind === 'added'}><span class="number" aria-hidden="true">{i + 1}</span>{#if typeof line === 'string'}<code>{line}</code>{:else}<code>{line.before}<mark>{line.word}</mark>{line.after}</code>{/if}</div>
				{/each}
			</div>
		{/each}
	</div>
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.diff {
			margin-top: 1rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			background-color: var(--color-surface);
			overflow: hidden;
		}
		.file {
			padding: 0.375rem 1rem;
			border-bottom: 1px solid var(--color-line);
			font-family: var(--font-mono);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.sides {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: 1.7;
		}
		.side + .side {
			border-left: 1px solid var(--color-line);
		}
		.line {
			display: flex;
			white-space: pre;
			overflow: hidden;
			&.removed {
				background-color: var(--color-bad-soft);
			}
			&.added {
				background-color: var(--color-good-tint);
			}
		}
		.number {
			flex: none;
			width: 2.5rem;
			padding-right: 0.75rem;
			text-align: right;
			color: var(--color-faint);
			user-select: none;
		}
		code {
			color: var(--color-ink-soft);
		}
		mark {
			border-radius: 0.2em;
			color: var(--color-ink);
			.removed & {
				background-color: color-mix(
					in oklab,
					var(--color-bad) 35%,
					transparent
				);
			}
			.added & {
				background-color: color-mix(
					in oklab,
					var(--color-good) 35%,
					transparent
				);
			}
		}
	}
</style>
