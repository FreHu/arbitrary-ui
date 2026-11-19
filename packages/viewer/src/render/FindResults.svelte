<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import type { ValueHit } from '@arbitrary-ui/core/infer/value-search';
	import { inBackground } from './in-background';
	import { rootOf } from './shadow';
	import { hintAt, settings, type RenderSettings } from './context';
	import type { DocumentFind } from './document-find.svelte';
	import { markdownHitName } from './markdown-names';

	/**
	 * Lists what a find found, each match with where it is, the one in view marked; choosing one goes
	 * there. Under a FindBox, in its `below`.
	 */
	let {
		find,
		id,
		words = settings(),
		rows = false
	}: {
		find: DocumentFind;
		/** Fills the box's `aria-controls`. */
		id: string;
		/** Sets how fields are named: their labels and the reader's format. A host outside the preview passes its own. */
		words?: Pick<RenderSettings, 'hints' | 'schemaHints' | 'format'>;
		/** Puts a match on a line, where it is beside its text: for a list as wide as the window. */
		rows?: boolean;
	} = $props();

	const fmt = (n: number) => formatCount(n, words.format.locale);
	let list = $state<HTMLElement>();

	// The match in view stays in view in the list too.
	$effect(() => {
		const at = find.at;
		if (at === undefined) return;
		inBackground(
			tick().then(() =>
				list
					?.querySelector(`[data-hit="${at}"]`)
					?.scrollIntoView({ block: 'nearest' })
			)
		);
	});

	/** Says where a value is, as the preview names it: labels for fields, positions for list items. */
	function where(hit: ValueHit): string {
		const { path } = hit;
		if (!path.length) return t('find.wholeDocument');
		return (
			markdownHitName(find.document, hit, segment)
			?? path.map((p, i) => segment(p, path.slice(0, i + 1))).join(' › ')
		);
	}
	const segment = (p: string | number, at: Path) =>
		typeof p === 'number'
			? t('find.item', { n: fmt(p + 1) })
			: keyLabel(p, words.format, hintAt(words, at)?.label);

	/**
	 * Arrows move between the matches as in a menu, Home and End to the first and last; up from
	 * the first goes back to the box that controls the list. Enter opens the one focused.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (!list) return;
		const hits = [...list.querySelectorAll<HTMLElement>('.au-find-hit')];
		const i = hits.indexOf(e.target as HTMLElement);
		if (i < 0) return;
		let next: HTMLElement | null | undefined;
		if (e.key === 'ArrowDown') next = hits[Math.min(i + 1, hits.length - 1)];
		else if (e.key === 'ArrowUp')
			next =
				i > 0
					? hits[i - 1]
					: rootOf(list).querySelector<HTMLElement>(
							`[aria-controls="${CSS.escape(id)}"]`
						);
		else if (e.key === 'Home') next = hits[0];
		else if (e.key === 'End') next = hits.at(-1);
		else return;
		e.preventDefault();
		next?.focus();
	}

	/** Cuts a hit's text into plain and matched runs. */
	function runs({ text, ranges }: ValueHit) {
		const out: { text: string; match: boolean }[] = [];
		let from = 0;
		for (const [a, b] of ranges) {
			if (a > from) out.push({ text: text.slice(from, a), match: false });
			out.push({ text: text.slice(a, b), match: true });
			from = b;
		}
		if (from < text.length) out.push({ text: text.slice(from), match: false });
		return out;
	}
</script>

{#if find.found?.hits.length}
	{@const found = find.found}
	<ul
		{id}
		bind:this={list}
		class={['au-find-results', 'results', rows && 'rows']}
		aria-label={t('find.results')}
	>
		{#each found.hits as hit, i (i)}
			<li>
				<button
					class="au-find-hit hit"
					class:au-find-current={i === find.at}
					data-hit={i}
					aria-current={i === find.at ? 'true' : undefined}
					onclick={() => find.go(i)}
					{onkeydown}
				>
					<span class="where">
						{where(hit)}
					</span>
					<span class="text">
						{#if hit.cutStart}…{/if}{#each runs(hit) as r, j (j)}{#if r.match}<mark
									class="match"
								>
									{r.text}
								</mark>{:else}{r.text}{/if}{/each}{#if hit.cutEnd}…{/if}
					</span>
				</button>
			</li>
		{/each}
		{#if found.total > found.hits.length}
			<li class="more">
				{t('find.listed', {
					listed: fmt(found.hits.length),
					n: fmt(found.total)
				})}
			</li>
		{/if}
	</ul>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.results {
			margin-top: 0.375rem;
			min-height: 0;
			overflow-y: auto;
			padding-block: 0.25rem;
			border-top: 1px solid var(--color-line);
		}
		.hit {
			display: block;
			width: 100%;
			padding: 0.25rem 0.625rem;
			text-align: left;
			&[aria-current='true'] {
				background-color: var(--color-accent-soft);
			}
			@media (hover: hover) {
				&:not([aria-current='true']):hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.where,
		.text {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.where,
		.more {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.match {
			background-color: transparent;
			font-weight: 600;
			color: var(--color-ink);
			text-decoration-line: underline;
			text-decoration-color: var(--color-accent-solid);
			text-decoration-thickness: 2px;
			text-underline-offset: 2px;
		}
		.more {
			padding: 0.25rem 0.625rem;
		}
		/* A match a line: where it is in a column of its own, its text beside it. */
		.rows {
			margin-top: 0;
			border-top-width: 0;
			.hit {
				display: grid;
				grid-template-columns: clamp(8rem, 25%, 20rem) minmax(0, 1fr);
				align-items: baseline;
				gap: 1rem;
				padding-block: 0.125rem;
			}
		}
	}
</style>
