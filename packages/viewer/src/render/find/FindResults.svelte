<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { valueAt } from '@arbitrary-ui/core/infer/guards';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { fieldLabel } from '../field-label';
	import type { ValueHit } from '@arbitrary-ui/core/infer/value-search';
	import { inBackground } from '../in-background';
	import { bringIntoView } from '../bring-into-view';
	import { rootOf } from '../shadow';
	import { settings, type RenderSettings } from '../context';
	import type { DocumentFind } from './document-find.svelte';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import { embeddedHitName, markdownHitName } from '../markdown/markdown-names';
	import { plainKey } from '../typing';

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
		words?: Pick<RenderSettings, 'auiOptions' | 'schemaOptions' | 'format'>;
		/** Puts a match on a line, where it is beside its text: for a list as wide as the window. */
		rows?: boolean;
	} = $props();

	const fmt = (n: number) => formatCount(n, words.format.locale);
	let list = $state<HTMLElement>();

	/** Holds how many matches the list shows before it scrolls, so it covers little of the document. */
	const SHOWN = 5;

	// As tall as its first matches, under a box over the document; a list as wide as the window has its own room.
	$effect(() => {
		if (!list || rows || !find.found?.hits.length) return;
		const hits = list.querySelectorAll<HTMLElement>(':scope > li');
		const last = hits[Math.min(SHOWN, hits.length) - 1];
		if (!last) return;
		const pad = parseFloat(getComputedStyle(list).paddingBottom) || 0;
		list.style.maxHeight = `${last.offsetTop + last.offsetHeight + pad}px`;
	});

	// The match in view stays in view in the list too.
	$effect(() => {
		const at = find.at;
		if (at === undefined) return;
		inBackground(
			tick().then(() => {
				const hit = list?.querySelector(`[data-hit="${at}"]`);
				if (hit) bringIntoView(hit, 'nearest');
			})
		);
	});

	/** Says where a value is, as named in the preview: labels for fields, positions for list items. */
	function where(hit: ValueHit): string {
		const { path } = hit;
		if (!path.length) return t('find.wholeDocument');
		const embed = find.embedAt(hit);
		if (embed && find.document instanceof MarkdownDoc)
			return embeddedHitName(find.document, hit, embed, (p, at) =>
				segment(p, at, embed)
			);
		return (
			markdownHitName(find.document, hit, segment)
			?? path.map((p, i) => segment(p, path.slice(0, i + 1))).join(' › ')
		);
	}
	const segment = (
		p: string | number,
		at: Path,
		by: Pick<RenderSettings, 'auiOptions' | 'schemaOptions'> = words
	) =>
		typeof p === 'number'
			? t('find.item', { n: fmt(p + 1) })
			: fieldLabel(
					{ ...by, format: words.format },
					at,
					// An embedded file's places aren't the document's.
					by === words ? valueAt(find.document, at.slice(0, -1)) : undefined
				);

	/**
	 * Arrows move between the matches as in a menu, Home and End to the first and last; up from
	 * the first goes back to the box that controls the list. Enter opens the one focused.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (!list || !plainKey(e)) return;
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
	{const found = $derived(find.found)}
	<ul
		{id}
		bind:this={list}
		class={['au-find-results', 'results', rows && 'rows']}
		aria-label={t('find.results')}
	>
		{#each found.hits as hit, k (k)}
			{const i = $derived(found.listed[k])}
			{const hidden = $derived(find.hidden.get(i))}
			<li>
				<button
					class={[
						['au-find-hit hit', hidden && 'au-find-hidden hidden'],
						{ 'au-find-current': i === find.at }
					]}
					data-hit={i}
					aria-current={i === find.at ? 'true' : undefined}
					onclick={() => find.pick(i)}
					{onkeydown}
				>
					<span class="where small-note">
						{where(hit)}
					</span>
					<span class="text">
						{#if hit.cutStart}…{/if}{#each runs(hit) as r, j (j)}{#if r.match}<mark
									class="match"
								>
									{r.text}
								</mark>{:else}{r.text}{/if}{/each}{#if hit.cutEnd}…{/if}
					</span>
					{#if hidden}
						<span class="why small-note">
							{t(
								hidden === 'filter'
									? 'find.hiddenByFilter'
									: 'find.hiddenBySearch'
							)}
						</span>
					{/if}
				</button>
				{#if hidden && find.offered === i}
					<!-- The filter is part of the view the reader set: cleared only on their word. -->
					<button
						class="secondary-button offer"
						onclick={() => inBackground(find.showOffered())}
					>
						{t(
							hidden === 'filter'
								? 'table.clearFiltersButton'
								: 'common.clearSearch'
						)}
					</button>
				{/if}
			</li>
		{/each}
		{#if found.total > found.hits.length}
			<li class="more small-note">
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
			/* What the matches' offsets are measured from (the height above). */
			position: relative;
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
		/* A match a table's filter or search hides: listed, dimmed, passed over by the steps. */
		.hidden .text {
			opacity: 0.6;
		}
		.why {
			display: block;
			font-style: italic;
		}
		.offer {
			margin: 0.125rem 0.625rem 0.375rem;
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
