<script lang="ts">
	import IconChevronDown from '~icons/lucide/chevron-down';
	import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ContextMenu from '@arbitrary-ui/viewer/render/ContextMenu.svelte';
	import { below } from '@arbitrary-ui/viewer/render/floating';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import Banner from './Banner.svelte';
	import type { Side } from './sides.ts';

	/**
	 * Names the sides of a comparison with a text no file holds, each a button for its menu: to give a pasted
	 * text a name of its own, and to open one side alone.
	 */
	let {
		sides,
		onrename,
		onopen
	}: {
		sides: readonly Side[];
		onrename: (side: Side) => void;
		onopen: (side: Side) => void;
	} = $props();

	/** Marks where a side's name sits in the sentence, so the name can be a button inside a translated one. */
	const MARK = String.fromCharCode(0xe000);
	const parts = $derived(
		t('app.comparingSides', {
			sides: listOf(
				sides.map((_, i) => `${MARK}${i}${MARK}`),
				'conjunction'
			)
		})
			.split(MARK)
			.map((s, i) => (i % 2 ? sides[Number(s)] : s))
	);

	/** Holds the side whose menu is open, and where. */
	let open = $state.raw<{
		side: Side;
		anchor: HTMLElement;
		x: number;
		y: number;
	}>();

	const itemsOf = (side: Side): MenuItem[] => [
		...(side.doc?.pasted
			? [{ label: t('folders.rename'), onclick: () => onrename(side) }]
			: []),
		{ label: t('app.openAlone'), onclick: () => onopen(side) }
	];
</script>

<Banner tone="note">
	{#each parts as part, i (i)}
		{#if typeof part === 'string'}{part}{:else}<button
				class="side"
				aria-haspopup="menu"
				aria-expanded={open?.side === part}
				onclick={(e) => {
					const anchor = e.currentTarget;
					open =
						open?.side === part
							? undefined
							: { side: part, anchor, ...below(anchor) };
				}}
			>
				{part.key}<IconChevronDown
					class="icon"
					aria-hidden="true"
				/>
			</button>{/if}
	{/each}
</Banner>
{#if open}
	<ContextMenu
		x={open.x}
		y={open.y}
		anchor={open.anchor}
		items={itemsOf(open.side)}
		label={open.side.key}
		onclose={() => (open = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.side {
			max-width: 100%;
			overflow-wrap: anywhere;
			text-align: start;
			font-weight: var(--weight-medium);
			@media (hover: hover) {
				&:hover {
					text-decoration-line: underline;
				}
			}
			& :global(.icon) {
				display: inline;
				width: 0.875rem;
				height: 0.875rem;
				margin-inline-start: 0.125rem;
				vertical-align: -0.125rem;
			}
		}
	}
</style>
