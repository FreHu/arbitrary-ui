<script lang="ts">
	import type { LinkFollower } from './link-follower.svelte.ts';
	import LinkNote from './LinkNote.svelte';

	/** Shows what `follower` has to say of the last link that stayed shut, drawn anew for each. */
	let { follower }: { follower: LinkFollower } = $props();
</script>

{#key follower.note}
	{#if follower.note}
		<LinkNote
			{...follower.note}
			onclose={() => (follower.note = undefined)}
		/>
	{/if}
{/key}
