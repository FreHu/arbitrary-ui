<!-- Shows what has no place of its own in the text to change value by value (markNotInPlace). -->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { markNotInPlace, type NotInPlace } from './context';

	let { why, children }: { why: NotInPlace; children: Snippet } = $props();

	// What renders below asks once, as it is made.
	markNotInPlace(untrack(() => why));
</script>

{@render children()}
