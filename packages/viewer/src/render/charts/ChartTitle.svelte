<script lang="ts">
	import { sumText } from '../SumText.svelte';

	/** Shows a chart's heading, a sum's ∑ in it as an icon (sumText). */
	let { title }: { title: string } = $props();
</script>

<span class="chart-title">{@render sumText(title)}</span>
