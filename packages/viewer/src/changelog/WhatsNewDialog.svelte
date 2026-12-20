<script lang="ts">
	import ChangelogDialog from './ChangelogDialog.svelte';
	import type { WhatsNew } from './whats-new.svelte';

	/** Shows What's new while `news` has versions to show; closing it empties them. */
	let { news }: { news: WhatsNew } = $props();
</script>

{#if news.entries.length}
	<ChangelogDialog
		entries={news.entries}
		since={null}
		onclose={() => news.close()}
	/>
{/if}
