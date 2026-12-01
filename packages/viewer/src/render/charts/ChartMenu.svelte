<script lang="ts">
	import { imageItems } from './chart-image';
	import { csvItem } from './csv-item';
	import type { MenuItem } from '../menu';
	import PointerMenu from '../PointerMenu.svelte';

	/**
	 * Shows a chart's right-click menu: its own lines, then taking it along as a picture and its values
	 * as CSV. `title` names the downloaded files.
	 */
	let {
		for: figure,
		title,
		rows,
		items = () => []
	}: {
		for?: HTMLElement;
		title: string;
		/** Gives what it shows as CSV: the header, then a line a value. */
		rows: () => (string | number)[][];
		items?: () => MenuItem[];
	} = $props();
</script>

<PointerMenu
	for={figure}
	items={() => [...items(), ...imageItems(figure, title), csvItem(title, rows)]}
/>
