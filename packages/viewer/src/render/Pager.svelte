<script lang="ts">
	import { tooltip } from './tooltip';
	import { BUTTON, PAGE_SIZES, SELECT, type JumpKey } from './table-view';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/**
	 * Page buttons, the range shown and rows per page. While selecting, each button names its key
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
		/** Lines in all pages; few enough and there's no size to pick. */
		lineCount: number;
		pageSizes: number[];
		pageSize: number;
		selecting: boolean;
		/** While selecting: there are rows to move between. */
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
	symbol: string,
	label: string,
	disabled: boolean,
	to: number
)}
	<button
		class={BUTTON}
		class:key={selecting}
		disabled={selecting ? !canJump : disabled}
		aria-label={label}
		use:tooltip={selecting
			? t('table.pageButtonKey', { action: label, key: KEY_NAMES[key] })
			: label}
		onclick={() => (selecting ? onjump(key) : onpage(to))}
	>
		{selecting ? KEY_NAMES[key] : symbol}
	</button>
{/snippet}

<div class="tool-row pager">
	{#if pageCount > 1}
		{@render pageButton('Home', '«', t('table.firstPage'), current === 0, 0)}
		{@render pageButton(
			'PageUp',
			'‹',
			t('table.previousPage'),
			current === 0,
			current - 1
		)}
		<span class="range paged">{rangeText}</span>
		{@render pageButton(
			'PageDown',
			'›',
			t('table.nextPage'),
			current >= pageCount - 1,
			current + 1
		)}
		{@render pageButton(
			'End',
			'»',
			t('table.lastPage'),
			current >= pageCount - 1,
			pageCount - 1
		)}
	{:else}
		<span class="range">{rangeText}</span>
	{/if}
	{#if lineCount > PAGE_SIZES[0]}
		<select
			bind:value={pageSize}
			onchange={() => onpage(0)}
			aria-label={t('table.rowsPerPage')}
			use:tooltip={t('table.rowsPerPage')}
			class="{SELECT} page-size"
		>
			{#each pageSizes as size (size)}<option value={size}>
					{size}
				</option>{/each}
		</select>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.pager {
			gap: 0.375rem;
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
			margin-left: 0.25rem;
		}
	}
</style>
