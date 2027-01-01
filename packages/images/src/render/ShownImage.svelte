<script lang="ts">
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { AsyncValue } from '@arbitrary-ui/viewer/render/async-value.svelte.ts';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import IconImageOff from '~icons/lucide/image-off';
	import type { ImageSource } from '../infer/gallery';
	import { whyUndrawn } from '../infer/image';
	import { drawBitmap, thumbnailOf } from './thumbnail';
	import { whyNotShown, type Undrawn } from './thumbnail-why';

	/**
	 * Shows one image: from the data, or read from the opened folder as a blob: URL once
	 * `wanted` (a thumbnail scrolled near), never from the web. One the browser doesn't draw (HEIC,
	 * TIFF) shows the preview its EXIF carries; one that can't show says why. As a `thumbnail`, a file's
	 * image is made small once and drawn still: a full image scaled down by CSS is decoded again
	 * whenever it is drawn, and an animated GIF draws every frame.
	 */
	let {
		source,
		wanted = true,
		thumbnail = false,
		class: className
	}: {
		source: ImageSource;
		wanted?: boolean;
		thumbnail?: boolean;
		class?: string;
	} = $props();

	const s = settings();
	const file = new FileBeside(s, () =>
		wanted && 'local' in source ? source.local : undefined
	);
	const src = $derived('inline' in source ? source.inline : file.url);
	let broken = $state(false);

	$effect(() => {
		void src;
		broken = false;
	});

	/** Holds the thumbnail made from the file; where the browser couldn't decode it, `error` (the img then says why). */
	const thumb = new AsyncValue(
		() => {
			const blob = thumbnail ? file.blob : undefined;
			return blob && thumbnailOf(blob);
		},
		{ dispose: (b) => b.close(), report: false }
	);
	const small = $derived(thumb.error ? 'failed' : thumb.current);

	/** Holds what the file's bytes say about why the browser couldn't draw it, with its own preview as a blob: URL. */
	const inspected = new AsyncValue<Undrawn>(
		() => {
			const blob = file.blob;
			if (!broken || !blob) return undefined;
			return blob.arrayBuffer().then(async (b) => {
				const why = await whyUndrawn(new Uint8Array(b));
				if ('damaged' in why) return why;
				const preview =
					why.preview
					&& URL.createObjectURL(
						new Blob([why.preview as Uint8Array<ArrayBuffer>], {
							type: 'image/jpeg'
						})
					);
				return { format: why.format, preview };
			});
		},
		{
			dispose: (u) => {
				if ('preview' in u && u.preview) URL.revokeObjectURL(u.preview);
			}
		}
	);
	/** Says why the browser couldn't draw it, once it tried and the file was looked at. */
	const undrawn: Undrawn | undefined = $derived.by(() => {
		if (!broken) return undefined;
		return file.blob ? inspected.current : { damaged: true };
	});

	const why = $derived(
		whyNotShown(s, 'local' in source ? source.local : '', file, undrawn)
	);
	const preview = $derived(
		undrawn && 'preview' in undrawn ? undrawn.preview : undefined
	);
</script>

{#if preview}
	<img
		src={preview}
		alt=""
		decoding="async"
		class={className}
		{@attach tooltip(() => why)}
	/>
{:else if why}
	<span
		class={['unreadable', className]}
		{@attach tooltip(() => why)}
	>
		<IconImageOff aria-hidden="true" />
	</span>
{:else if small instanceof ImageBitmap}
	<canvas
		class={className}
		{@attach drawBitmap(small)}
	></canvas>
{:else if thumbnail && file.blob && !small}
	<span class={['pending', className]}></span>
{:else if src && !broken}
	<img
		{src}
		alt=""
		decoding="async"
		class={className}
		onerror={() => (broken = true)}
	/>
{:else}
	<span class={['pending', className]}></span>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.unreadable,
		.pending {
			display: flex;
			align-items: center;
			justify-content: center;
			background-color: var(--color-tint);
			color: var(--color-muted);
		}
		.unreadable :global(svg) {
			width: 1.5rem;
			height: 1.5rem;
		}
	}
</style>
