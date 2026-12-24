<script lang="ts">
	import { tooltip } from '../tooltip.svelte.ts';
	import { ICON_BUTTON, PAGE_SIZES, SELECT, type JumpKey } from './table-view';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Component } from 'svelte';
	import IconChevronLeft from '~icons/lucide/chevron-left';
	import IconChevronRight from '~icons/lucide/chevron-right';

	/**
	 * Shows page buttons, the range shown and rows per page. While selecting, each button names its key
	 * and does what the key does, moving the active row a page at a time.
	 */
	let {
		current,
		pageCount,
		rangeText,
		lineCount,
		pageSizes,
		pageSize = $bindable(),
		selecting,
		canJump,
		onpage,
		onjump
	}: {
		current: number;
		pageCount: number;
		rangeText: string;
		/** Counts lines in all pages; few enough and there's no size to pick. */
		lineCount: number;
		pageSizes: number[];
		pageSize: number;
		selecting: boolean;
		/** Marks that, while selecting, there are rows to move between. */
		canJump: boolean;
		onpage: (page: number) => void;
		onjump: (key: JumpKey) => void;
	} = $props();

	const KEY_NAMES: Record<JumpKey, string> = {
		Home: 'Home',
		PageUp: 'PgUp',
		PageDown: 'PgDn',
		End: 'End'
	};
</script>

{#snippet pageButton(
	key: JumpKey,
	Icon: Component,
	label: string,
	disabled: boolean,
	to: number
)}
	<button
		class={[ICON_BUTTON, { key: selecting }]}
		disabled={selecting ? !canJump : disabled}
		aria-label={label}
		{@attach tooltip(() =>
			selecting
				? t('table.pageButtonKey', { action: label, key: KEY_NAMES[key] })
				: label
		)}
		onclick={() => (selecting ? onjump(key) : onpage(to))}
	>
		{#if selecting}
			{KEY_NAMES[key]}
		{:else}
			<Icon aria-hidden="true" />
		{/if}
	</button>
{/snippet}

<div class="tool-row pager">
	{#if lineCount > PAGE_SIZES[0]}
		<select
			bind:value={pageSize}
			onchange={() => onpage(0)}
			aria-label={t('common.itemsPerPage')}
			{@attach tooltip(() => t('common.itemsPerPage'))}
			class="{SELECT} page-size"
		>
			{#each pageSizes as size (size)}<option value={size}>
					{size}
				</option>{/each}
		</select>
	{/if}
	<!-- No first and last page buttons: they took a phone's room, and the range shows where you are. -->
	{#if pageCount > 1}
		{@render pageButton(
			'PageUp',
			IconChevronLeft,
			t('table.previousPage'),
			current === 0,
			current - 1
		)}
		<span class="range paged">{rangeText}</span>
		{@render pageButton(
			'PageDown',
			IconChevronRight,
			t('table.nextPage'),
			current >= pageCount - 1,
			current + 1
		)}
	{:else}
		<span class="range">{rangeText}</span>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* At the right edge, wherever it sits: the toolbar above the table, or the row under it. */
		.pager {
			gap: 0.375rem;
			margin-left: auto;
			/* Under a finger: room for each arrow's 44px target (controls.css), and arrows and the
			   list, which can't reach past itself, 36px drawn. */
			@media (pointer: coarse) {
				gap: 0.75rem;
				& :global(:is(select, button)) {
					min-width: 2.25rem;
					min-height: 2.25rem;
					align-items: center;
					justify-content: center;
				}
			}
		}
		/* While selecting, a button names its key. */
		.key {
			font-family: var(--font-mono);
			font-size: 10px;
		}
		.range {
			font-variant-numeric: tabular-nums;
		}
		.paged {
			padding-inline: 0.25rem;
		}
		.page-size {
			margin-right: 0.25rem;
		}
	}
</style>
