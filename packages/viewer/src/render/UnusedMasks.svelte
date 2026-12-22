<script lang="ts">
	import {
		unusedMaskText,
		type UnusedMask
	} from '@arbitrary-ui/core/input/sidecar-options';
	import {
		unusedMasks,
		withFilesRead
	} from '@arbitrary-ui/core/infer/unused-masks';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
	import type { EmbeddedFile } from './find/embedded-files.svelte';

	/**
	 * Says, above a document, which masks its aui file sets that hide nothing in it, and which the aui files of the
	 * files it embeds set that hide nothing in those. Whoever wrote one believes the
	 * value is hidden: it is said where the view can be saved, before the document goes to anyone.
	 */
	let {
		patterns,
		value,
		auiOptions,
		embeds,
		onnotes,
		onunused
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
		/** Hears of the masks in place of the notes (ViewerHost.maskWarning). */
		onunused?: (masks: readonly UnusedMask[]) => void;
	} = $props();

	/** Holds the document with the files read in their embeds' places. */
	const whole = $derived.by(() => {
		if (!(value instanceof MarkdownDoc) || !embeds.length) return value;
		const files = new Map(embeds.map((e) => [Number(e.path[1]), e.value]));
		return withFilesRead(value, (i) => files.get(i));
	});
	const masks: UnusedMask[] = $derived([
		...(patterns.length ? unusedMasks(patterns, whole, auiOptions) : []),
		...embeds.flatMap((e) => e.unusedMasks)
	]);
	/** Holds each note once: a file embedded twice has the same masks. */
	const notes = $derived([...new Set(masks.map(unusedMaskText))]);
	$effect(() => onnotes?.(notes));
	$effect(() => {
		if (masks.length) onunused?.(masks);
	});
</script>

{#each onunused ? [] : notes as note (note)}
	<div
		class="au-mask-unused banner warn screen-only"
		role="status"
	>
		{note}
	</div>
{/each}
