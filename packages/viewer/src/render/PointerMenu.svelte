<script lang="ts">
	import ContextMenu from './ContextMenu.svelte';
	import { openAt, type MenuItem } from './menu';

	/**
	 * Shows a right-click menu where the pointer is, for a chart or a drawing: on `for` (its figure), or
	 * wherever the caller sets `at` (`openAt`). The lines are asked for as it opens, so they show
	 * what's chosen now; with none, the browser's own menu opens instead.
	 */
	let {
		for: target,
		at = $bindable(),
		items
	}: {
		for?: HTMLElement;
		at?: { x: number; y: number };
		items: () => MenuItem[];
	} = $props();

	$effect(() => {
		if (!target) return;
		const open = (e: MouseEvent) => {
			if (items().length) at = openAt(e);
		};
		target.addEventListener('contextmenu', open);
		return () => target.removeEventListener('contextmenu', open);
	});
</script>

{#if at}
	<ContextMenu
		x={at.x}
		y={at.y}
		items={items()}
		onclose={() => (at = undefined)}
	/>
{/if}
