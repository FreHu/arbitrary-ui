<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- a link the document's text holds, to a file beside it, never an app route */
	import type { MarkdownEmbed } from '@arbitrary-ui/core/infer/markdown-embeds';

	/** Renders a link that embeds the file it names (`[Timings](timings.csv "embed")`) as the link. */
	let { block }: { block: MarkdownEmbed } = $props();
</script>

<p class="au-markdown-embed">
	<a
		href={block.href}
		target="_blank"
		rel="noreferrer noopener"
	>
		{block.caption}
	</a>
</p>
