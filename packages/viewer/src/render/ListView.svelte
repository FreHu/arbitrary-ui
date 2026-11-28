<script lang="ts">
	import { tooltip } from './tooltip';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { isShortNumberList } from '@arbitrary-ui/core/infer/shape';
	import { untrack } from 'svelte';
	import {
		objectInvalidTitle,
		optionsAt,
		pathAttr,
		revealBelow,
		settings
	} from './context';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Value from './Value.svelte';

	let {
		items,
		key,
		path = [],
		depth = 0,
		indexes = false
	}: {
		items: unknown[];
		key?: string;
		path?: Path;
		depth?: number;
		/** Shows each item's position beside it; off unless the section's header turns it on. */
		indexes?: boolean;
	} = $props();

	/** Shows ten first: a long list shouldn't push everything after it off screen. */
	const FIRST = 10;
	const STEP = 50;
	let limit = $state(FIRST);
	const s = settings();
	// A path to reveal through an item past the ones shown: show up to it.
	$effect(() => {
		const i = Number(revealBelow(s.reveal, path)?.[0]);
		if (Number.isInteger(i) && i >= untrack(() => limit)) limit = i + 1;
	});
	/** Objects and longer lists get a card; a value that reads inline doesn't need one. */
	const boxed = (item: unknown) =>
		item !== null && typeof item === 'object' && !isShortNumberList(item);
	const visible = $derived(items.slice(0, limit));
	/**
	 * Booleans among other values (`[true, "left", "right", false]`) read as written: a ✓ beside
	 * words would hide which value it is.
	 */
	const mixed = $derived(
		items.some((v) => typeof v === 'boolean')
			&& items.some((v) => typeof v !== 'boolean')
	);
	const itemOptions = (item: unknown, at: Path) =>
		mixed && typeof item === 'boolean'
			? { ...optionsAt(s, at), format: 'text' as const }
			: undefined;
	/** A list of plain text reads as bullet points; a position only means something in data. */
	const prose = $derived(items.every((item) => typeof item === 'string'));
</script>

{#if items.length === 1}
	<!-- One item needs no numbering or card; it reads as the value itself, at the list's level
	     (its sections open as the list's would). A list in a list still counts, so nesting stays capped. -->
	<div
		class="au-list au-single single"
		data-path={pathAttr(s, [...path, 0])}
	>
		<Value
			value={items[0]}
			{key}
			path={[...path, 0]}
			depth={Array.isArray(items[0]) ? depth + 1 : depth}
		/>
	</div>
{:else}
	<svelte:element
		this={prose ? 'ul' : 'ol'}
		class="au-list list"
	>
		{#each visible as item, i (i)}
			{@const invalid = objectInvalidTitle(s, [...path, i])}
			<!-- Baseline-aligned: the marker sits on the first line of its item's text. -->
			<li
				class="au-item"
				class:au-invalid={!!invalid}
				use:tooltip={invalid}
				data-index={i}
				data-path={pathAttr(s, [...path, i])}
			>
				{#if prose || indexes}
					<span
						class="marker"
						aria-hidden={prose || undefined}
					>
						{prose ? '•' : i}
					</span>
				{/if}
				<!-- Not w-fit: an object is a size container, whose content doesn't give it a width. -->
				<div
					class="content"
					class:au-boxed={boxed(item)}
					class:boxed={boxed(item)}
				>
					<Value
						value={item}
						{key}
						fieldOptions={itemOptions(item, [...path, i])}
						path={[...path, i]}
						depth={depth + 1}
					/>
				</div>
			</li>
		{/each}
	</svelte:element>
{/if}
{#if items.length > limit}
	<button
		class="link more"
		onclick={() => (limit += STEP)}
	>
		{items.length - limit <= STEP
			? t('value.showMore', {
					n: String(items.length - limit),
					count: items.length - limit
				})
			: t('value.showMoreOf', {
					step: String(STEP),
					n: String(items.length - limit)
				})}
	</button>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.single {
			min-width: 0;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.list {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			min-width: 0;
		}
		.marker {
			width: 1.5rem;
			flex-shrink: 0;
			text-align: right;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-variant-numeric: tabular-nums;
			color: var(--color-muted);
		}
		.content {
			flex: 1;
			min-width: 0;
		}
		.boxed {
			padding: 0.5rem 0.75rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
		}
		.more {
			margin-top: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
