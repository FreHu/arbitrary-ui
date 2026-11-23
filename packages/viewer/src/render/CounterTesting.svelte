<script lang="ts">
	import type { ValueProps } from '../plugins';

	/**
	 * Draws a plugin's value kind, in specs: its text and how often it was clicked, which the
	 * component keeps itself, as a playing sound would.
	 */
	let { f }: ValueProps = $props();
	let clicks = $state(0);
</script>

<button
	class="counter-testing"
	onclick={() => clicks++}
>
	{f.text}: {clicks}
</button>
