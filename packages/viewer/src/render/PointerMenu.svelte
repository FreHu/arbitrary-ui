<script lang="ts">
	import ContextMenu from './ContextMenu.svelte';
	import type { MenuItem } from './menu';

	/**
	 * A right-click menu where the pointer is, for a chart or a drawing: bind `at` and set it from
	 * the event (`openAt`); the lines are asked for as it opens, so they show what's chosen now.
	 */
	let {
		at = $bindable(),
		items
	}: {
		at?: { x: number; y: number };
		items: () => MenuItem[];
	} = $props();
</script>

{#if at}
	<ContextMenu
		x={at.x}
		y={at.y}
		items={items()}
		onclose={() => (at = undefined)}
	/>
{/if}
