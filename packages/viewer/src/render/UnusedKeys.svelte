<script lang="ts">
	import {
		ownMasks,
		unusedKeyText,
		unusedMaskText,
		type UnusedMask
	} from '@arbitrary-ui/core/input/sidecar-options';
	import {
		unusedMasks,
		withFilesRead
	} from '@arbitrary-ui/core/infer/unused-masks';
	import type { OwnKeys } from '@arbitrary-ui/core/infer/column-names';
	import { unmatchedKeys } from '@arbitrary-ui/core/infer/unmatched-keys';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
	import type { EmbeddedFile } from './find/embedded-files.svelte';

	/**
	 * Says, above a document, which masks its aui file sets that hide nothing in it, and which the aui files of the
	 * files it embeds set that hide nothing in those. Whoever wrote one believes the
	 * value is hidden: it is said where the view can be saved, before the document goes to anyone. Says too which
	 * other keys of its aui file match nothing, as the command line does: their options do nothing.
	 */
	let {
		own,
		value,
		auiOptions,
		embeds,
		onnotes,
		onunused
	}: {
		/** Lists the options the document's own aui file sets (ownKeys). */
		own: OwnKeys;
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

	const patterns = $derived(ownMasks(own));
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
	/** Limits the places looked at for a key: a bigger document is left to the command line, so the page never stalls. */
	const MOST = 200_000;
	/** Lists the options said elsewhere: a mask above, a comparison's rules in its notes. */
	const SAID = new Set(['mask', 'compare', 'expected']);
	const keys = $derived.by(() => {
		// A markdown file's keys name its blocks, which this doesn't place.
		if (value instanceof MarkdownDoc) return [];
		const others = Object.keys(own).filter((key) =>
			own[key].some((o) => !SAID.has(o))
		);
		return others.length
			? unmatchedKeys(others, value, auiOptions, MOST).map(unusedKeyText)
			: [];
	});
	$effect(() => onnotes?.(notes));
	$effect(() => {
		if (masks.length) onunused?.(masks);
	});
</script>

{#snippet said(note: string, name: string)}
	<div
		class="{name} banner warn screen-only"
		role="status"
	>
		{note}
	</div>
{/snippet}

{#each onunused ? [] : notes as note (note)}
	{@render said(note, 'au-mask-unused')}
{/each}
{#each keys as note (note)}
	{@render said(note, 'au-key-unused')}
{/each}
