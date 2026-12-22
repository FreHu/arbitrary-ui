<script lang="ts">
	import { unusedMaskNotes } from '@arbitrary-ui/core/input/sidecar-options';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
	import type { EmbeddedFile } from './find/embedded-files.svelte';

	/**
	 * Says, above a document, which masks its aui file sets that hide nothing in it. Whoever wrote one believes the
	 * value is hidden: it is said where the view can be saved, before the document goes to anyone.
	 */
	let {
		patterns,
		value,
		auiOptions,
		embeds,
		onnotes
	}: {
		/** Lists the keys of the masks the document's own aui file sets (ownMasks). */
		patterns: readonly string[];
		/** Holds the document as read. */
		value: unknown;
		auiOptions: AuiOptions;
		/** Holds the files its embeds show, whose fields its masks reach too. */
		embeds: readonly EmbeddedFile[];
		/** Hands the notes over, for a host to say them with an export too. */
		onnotes?: (notes: readonly string[]) => void;
	} = $props();

	/** Holds the document with the files read in their embeds' places. */
	const whole = $derived.by(() => {
		if (!(value instanceof MarkdownDoc) || !embeds.length) return value;
		const files = new Map(embeds.map((e) => [Number(e.path[1]), e.value]));
		return new MarkdownDoc(
			value.frontMatter,
			value.blocks.map((b, i) =>
				b.kind === 'embed' && files.has(i)
					? { kind: 'data', lang: '', name: b.name, value: files.get(i) }
					: b
			)
		);
	});
	const notes = $derived(unusedMaskNotes(patterns, whole, auiOptions));
	$effect(() => onnotes?.(notes));
</script>

{#each notes as note (note)}
	<div
		class="au-mask-unused banner warn screen-only"
		role="status"
	>
		{note}
	</div>
{/each}
