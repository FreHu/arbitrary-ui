<script lang="ts">
	import { tooltip } from './tooltip.svelte.ts';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { untrack } from 'svelte';
	import {
		objectInvalidTitle,
		optionsAt,
		pathAttr,
		revealBelow,
		settings
	} from './context';
	import {
		isPrimitive,
		isShortNumberList
	} from '@arbitrary-ui/core/infer/shape';
	import { isNumberList } from '@arbitrary-ui/core/infer/edit-numbers';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { changeable } from './Changeable.svelte';
	import { FieldEdits } from './field-edits.svelte';
	import ShowMore from './ShowMore.svelte';
	import Value from './Value.svelte';
	import type { GatheredItems } from './table/cells';

	let {
		items,
		key,
		path = [],
		depth = 0,
		indexes = false,
		gathered
	}: {
		items: unknown[];
		key?: string;
		path?: Path;
		depth?: number;
		/** Shows each item's position beside it; off unless the section's header turns it on. */
		indexes?: boolean;
		/** Says what the items take from the table they are of: a group's one item. */
		gathered?: GatheredItems;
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

	/** Names an item to a screen reader by its place, counted from 1. */
	const itemLabel = (i: number) => t('value.listItem', { n: String(i + 1) });
	/** Tells whether an item is changed whole: a value, or a list of numbers on its line. */
	const isOne = (item: unknown) => isPrimitive(item) || isNumberList(item);
	/** Changes the items that are values in place; an object's fields are its own. */
	const edits = new FieldEdits(s, () =>
		visible.flatMap((item, i) =>
			isOne(item)
				? {
						id: String(i),
						path: [...path, i],
						value: item,
						key,
						options:
							itemOptions(item, [...path, i]) ?? optionsAt(s, [...path, i]),
						label: itemLabel(i)
					}
				: []
		)
	);
	/** Gives an item's place where its value can be changed (`data-change`). */
	const changeId = (item: unknown, i: number) =>
		edits.able && isOne(item) ? String(i) : undefined;
</script>

{#if items.length === 1}
	{const onlyReadonly = $derived(
		isOne(items[0]) ? edits.readonly([...path, 0], items[0]) : undefined
	)}
	<!-- One item needs no numbering or card; it reads as the value itself, at the list's level
	     (its sections open as the list's would). A list in a list still counts, so nesting stays capped. -->
	<div
		class={[
			'au-list au-single single',
			{ 'au-editing': edits.able, 'au-changeable': changeId(items[0], 0) }
		]}
		{@attach tooltip(() => onlyReadonly)}
		{@attach edits.listen}
		data-path={pathAttr(s, [...path, 0])}
		data-change={changeId(items[0], 0)}
	>
		{#snippet only()}
			<Value
				value={items[0]}
				{key}
				path={[...path, 0]}
				depth={Array.isArray(items[0]) ? depth + 1 : depth}
				items={gathered}
			/>
		{/snippet}
		{#if isOne(items[0])}
			{@render changeable(
				edits,
				'0',
				itemLabel(0),
				items[0],
				onlyReadonly,
				only
			)}
		{:else}
			{@render only()}
		{/if}
	</div>
{:else}
	<svelte:element
		this={prose ? 'ul' : 'ol'}
		class={['au-list list', { 'au-editing': edits.able }]}
		{@attach edits.listen}
	>
		{#each visible as item, i (i)}
			{const invalid = $derived(objectInvalidTitle(s, [...path, i]))}
			{const readonly = $derived(
				isOne(item) ? edits.readonly([...path, i], item) : undefined
			)}
			<!-- Baseline-aligned: the marker sits on the first line of its item's text. -->
			<li
				class={[
					'au-item',
					{
						'au-invalid': !!invalid,
						'au-changeable': changeId(item, i),
						'au-readonly': !!readonly
					}
				]}
				{@attach tooltip(
					() => [invalid, readonly].filter(Boolean).join('\n') || undefined
				)}
				data-index={i}
				data-change={changeId(item, i)}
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
					class={['content', { 'au-boxed': boxed(item), boxed: boxed(item) }]}
				>
					{#snippet shown()}
						<Value
							value={item}
							{key}
							fieldOptions={itemOptions(item, [...path, i])}
							path={[...path, i]}
							depth={depth + 1}
						/>
					{/snippet}
					{#if isOne(item)}
						{@render changeable(
							edits,
							String(i),
							itemLabel(i),
							item,
							readonly,
							shown
						)}
					{:else}
						{@render shown()}
					{/if}
				</div>
			</li>
		{/each}
	</svelte:element>
{/if}
{#if items.length > limit}
	<ShowMore
		left={items.length - limit}
		step={STEP}
		onmore={() => (limit += STEP)}
	/>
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
	}
</style>
